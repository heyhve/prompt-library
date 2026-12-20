import { readPrompt } from '@/lib/community';
import { useState, useEffect } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import { doc, getDoc, setDoc, deleteDoc } from 'firebase/firestore';
import { ClipboardDocumentIcon, ClipboardDocumentCheckIcon, HeartIcon, PencilSquareIcon } from '@heroicons/react/24/outline';
import { HeartIcon as HeartSolidIcon } from '@heroicons/react/24/solid';
import { db } from '@/lib/firebase';
import { useAuth } from '@/contexts/AuthContext';
import { Prompt } from '@/types';
import toast from 'react-hot-toast';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from '@/components/ui/tooltip';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { ModelIcon } from '@/components/ModelIcon';
import { cn } from '@/lib/utils';
import { SharePrompt } from '@/components/SharePrompt';
import { ImagePreview } from '@/components/ImagePreview';
import { VoteButtons } from '@/components/VoteButtons';
import { isFeatureEnabled } from '@/lib/posthog';
import { PromptAuthor } from '@/components/PromptAuthor';
import { VisualPreviewGallery } from '@/components/VisualPreviewGallery';

export default function PromptDetail() {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const { user, isAdmin } = useAuth();
  const [prompt, setPrompt] = useState<Prompt | null>(null);
  const [isFavorite, setIsFavorite] = useState(false);
  const [isLoading, setIsLoading] = useState(true);
  const queryClient = useQueryClient();
  const [isCopied, setIsCopied] = useState(false);

  const toggleFavoriteMutation = useMutation({
    mutationFn: async ({ promptId, isFavorite }: { promptId: string; isFavorite: boolean }) => {
      if (!db) throw new Error('Database unavailable');
      if (!user) throw new Error('User not authenticated');

      const favoriteRef = doc(db, 'favorites', user.uid, 'prompts', promptId);

      if (isFavorite) {
        await deleteDoc(favoriteRef);
      } else {
        await setDoc(favoriteRef, {
          promptId,
          timestamp: new Date(),
        });
      }
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['favorites', user?.uid] });
      setIsFavorite(!isFavorite);
    },
    onError: (error) => {
      console.error('Error toggling favorite:', error);
      toast.error('Failed to update favorites');
    }
  });

  useEffect(() => {
    const fetchPrompt = async () => {
      if (!id) {
        toast.error('Invalid prompt ID');
        navigate('/');
        return;
      }

      setIsLoading(true);
      try {
        if (!db) throw new Error("Database unavailable");
        const data = await readPrompt(db, id, !!user);

        if (!data) {
          toast.error('Prompt not found');
          navigate('/');
          return;
        }


        // Validate required fields
        const requiredFields = ['title', 'content', 'description', 'category'];
        const missingFields = requiredFields.filter(field => !data[field]);

        if (missingFields.length > 0) {
          console.error('Missing required fields:', missingFields);
          toast.error('Invalid prompt data');
          navigate('/');
          return;
        }

        // Fetch user's vote if logged in
        let userVote: 'up' | 'down' | null = null;
        if (user) {
          try {
            const voteRef = doc(db, 'votes', user.uid, 'prompts', id);
            const voteSnap = await getDoc(voteRef);
            if (voteSnap.exists()) {
              userVote = voteSnap.data().vote;
            }
          } catch (error) {
            console.error('Error fetching user vote:', error);
            // Don't fail the whole prompt load if vote fetch fails
          }
        }

        const promptData = {
          id,
          isFeatured: !!data.isFeatured,
          isFlagged: !!data.isFlagged,
          creatorId: data.creatorId || "",
          title: data.title,
          description: data.description,
          content: data.content,
          category: data.category,
          model: data.model || '',
          modelType: Array.isArray(data.modelType) ? data.modelType : [data.modelType].filter(Boolean),
          tags: data.tags || [],
          userId: data.userId || data.authorId || '',
          authorId: data.authorId || data.userId || '',
          authorName: data.authorName || 'Anonymous',
          xUsername: data.xUsername,
          isPublic: data.isPublic === true,
          createdAt: data.createdAt?.toDate() || new Date(),
          updatedAt: data.updatedAt?.toDate() || new Date(),
          favorites: data.favorites || 0,
          favoriteUsers: data.favoriteUsers || [],
          upvotes: data.upvotes || 0,
          usageTips: data.usageTips || [],
          recommendedModels: data.recommendedModels || [],
          images: data.images || [],
          visualPreviews: Array.isArray(data.visualPreviews) ? data.visualPreviews : [],
          userVote,
          score: data.score || 0,
          voteCount: data.voteCount || 0,
        } as Prompt;

        setPrompt(promptData);

        // Check if user has favorited
        if (user) {
          try {
            const favoriteRef = doc(db, 'favorites', user.uid, 'prompts', id);
            const favoriteSnap = await getDoc(favoriteRef);
            setIsFavorite(favoriteSnap.exists());
          } catch (error) {
            console.error('Error checking favorite status:', error);
            setIsFavorite(false);
          }
        }
      } catch (error) {
        console.error('Error fetching prompt:', error);
        toast.error('Failed to load prompt. Please try again later.');
        // Don't navigate away on error, just show the error message
      } finally {
        setIsLoading(false);
      }
    };

    fetchPrompt();
  }, [id, user, navigate]);

  if (isLoading) {
    return (
      <div className="flex h-[50vh] items-center justify-center">
        <p className="text-lg text-muted-foreground">Loading...</p>
      </div>
    );
  }

  if (!prompt) {
    return (
      <div className="flex h-[50vh] items-center justify-center">
        <p className="text-lg text-muted-foreground">Prompt not found</p>
      </div>
    );
  }

  const handleCopy = async () => {
    if (!prompt) return;
    try {
      await navigator.clipboard.writeText(prompt.content);
      setIsCopied(true);
      toast.success('Prompt copied to clipboard!');
      setTimeout(() => setIsCopied(false), 2000); // Reset after 2 seconds
    } catch (error) {
      console.error('Failed to copy:', error);
      toast.error('Failed to copy prompt');
    }
  };

  const handleFavorite = () => {
    if (!user || !prompt) {
      toast.error('You must be logged in to favorite prompts');
      return;
    }
    toggleFavoriteMutation.mutate({ promptId: prompt.id, isFavorite });
  };

  const isAuthor = user?.uid === prompt?.authorId;
  const canEdit = user && prompt && (isAuthor || isAdmin());

  return (
    <div className="container py-8 max-w-4xl">
      <Card>
        <CardHeader>
          {/* Mobile layout */}
          <div className="block md:hidden w-full">
            {/* Row 1: Vote component */}
            {isFeatureEnabled('enable-voting') && (
              <div className="flex justify-start mb-2">
                <VoteButtons
                  promptId={prompt.id}
                  initialVote={prompt.userVote}
                  initialScore={prompt.score || 0}
                  layout="horizontal"
                />
              </div>
            )}
            {/* Row 2: Action icons */}
            <div className="flex justify-end items-center gap-2 mb-2">
              <div className="flex flex-wrap gap-1.5">
                {prompt?.modelType && (Array.isArray(prompt.modelType) ? prompt.modelType : [prompt.modelType].filter(Boolean)).map((model) => (
                  <TooltipProvider key={model}>
                    <Tooltip>
                      <TooltipTrigger asChild>
                        <div className={cn(
                          "inline-flex justify-center items-center w-7 h-7 rounded-full bg-secondary/10",
                          "ring-1 ring-inset ring-secondary/20"
                        )}>
                          <ModelIcon model={model} className="w-4 h-4 text-secondary-foreground" />
                        </div>
                      </TooltipTrigger>
                      <TooltipContent>
                        <p>{model}</p>
                      </TooltipContent>
                    </Tooltip>
                  </TooltipProvider>
                ))}
              </div>
              <SharePrompt
                promptId={prompt.id}
                title={prompt.title}
              />
              {user && (
                <TooltipProvider>
                  <Tooltip>
                    <TooltipTrigger asChild>
                      <Button
                        variant="ghost"
                        size="icon"
                        onClick={handleFavorite}
                        className={isFavorite ? "text-red-500 hover:text-red-600" : ""}
                      >
                        {isFavorite ? (
                          <HeartSolidIcon className="w-5 h-5" />
                        ) : (
                          <HeartIcon className="w-5 h-5" />
                        )}
                      </Button>
                    </TooltipTrigger>
                    <TooltipContent>
                      <p>{isFavorite ? "Remove from favorites" : "Add to favorites"}</p>
                    </TooltipContent>
                  </Tooltip>
                </TooltipProvider>
              )}
              {canEdit && (
                <TooltipProvider>
                  <Tooltip>
                    <TooltipTrigger asChild>
                      <Button
                        variant="ghost"
                        size="icon"
                        onClick={() => navigate(`/edit/${prompt.id}`)}
                      >
                        <PencilSquareIcon className="w-5 h-5" />
                      </Button>
                    </TooltipTrigger>
                    <TooltipContent>
                      <p>Edit prompt</p>
                    </TooltipContent>
                  </Tooltip>
                </TooltipProvider>
              )}
            </div>
            {/* Row 3: Title and author */}
            <div className="w-full">
              <CardTitle className="text-2xl break-words">{prompt?.title}</CardTitle>
              <CardDescription className="mt-1">
                Created by {prompt?.isPublic ? <PromptAuthor xUsername={prompt.xUsername} authorId={prompt.authorId} fallbackName={prompt.authorName || 'Anonymous'} /> : prompt?.authorName || 'Anonymous'}
              </CardDescription>
            </div>
          </div>
          {/* Desktop layout (unchanged) */}
          <div className="hidden md:flex justify-between items-start">
            <div className="flex gap-4 items-start">
              {isFeatureEnabled('enable-voting') && (
                <div className="flex-shrink-0">
                  <VoteButtons
                    promptId={prompt.id}
                    initialVote={prompt.userVote}
                    initialScore={prompt.score || 0}
                    layout="horizontal"
                  />
                </div>
              )}
              <div className="min-w-0 flex-1">
                <CardTitle className="text-3xl">{prompt?.title}</CardTitle>
                <CardDescription className="mt-2">
                  Created by {prompt?.isPublic ? <PromptAuthor xUsername={prompt.xUsername} authorId={prompt.authorId} fallbackName={prompt.authorName || 'Anonymous'} /> : prompt?.authorName || 'Anonymous'}
                </CardDescription>
              </div>
            </div>
            <div className="flex items-center gap-2">
              <div className="flex flex-wrap gap-1.5">
                {prompt?.modelType && (Array.isArray(prompt.modelType) ? prompt.modelType : [prompt.modelType].filter(Boolean)).map((model) => (
                  <TooltipProvider key={model}>
                    <Tooltip>
                      <TooltipTrigger asChild>
                        <div className={cn(
                          "inline-flex justify-center items-center w-7 h-7 rounded-full bg-secondary/10",
                          "ring-1 ring-inset ring-secondary/20"
                        )}>
                          <ModelIcon model={model} className="w-4 h-4 text-secondary-foreground" />
                        </div>
                      </TooltipTrigger>
                      <TooltipContent>
                        <p>{model}</p>
                      </TooltipContent>
                    </Tooltip>
                  </TooltipProvider>
                ))}
              </div>
              <SharePrompt
                promptId={prompt.id}
                title={prompt.title}
              />
              {user && (
                <TooltipProvider>
                  <Tooltip>
                    <TooltipTrigger asChild>
                      <Button
                        variant="ghost"
                        size="icon"
                        onClick={handleFavorite}
                        className={isFavorite ? "text-red-500 hover:text-red-600" : ""}
                      >
                        {isFavorite ? (
                          <HeartSolidIcon className="w-5 h-5" />
                        ) : (
                          <HeartIcon className="w-5 h-5" />
                        )}
                      </Button>
                    </TooltipTrigger>
                    <TooltipContent>
                      <p>{isFavorite ? "Remove from favorites" : "Add to favorites"}</p>
                    </TooltipContent>
                  </Tooltip>
                </TooltipProvider>
              )}
              {canEdit && (
                <TooltipProvider>
                  <Tooltip>
                    <TooltipTrigger asChild>
                      <Button
                        variant="ghost"
                        size="icon"
                        onClick={() => navigate(`/edit/${prompt.id}`)}
                      >
                        <PencilSquareIcon className="w-5 h-5" />
                      </Button>
                    </TooltipTrigger>
                    <TooltipContent>
                      <p>Edit prompt</p>
                    </TooltipContent>
                  </Tooltip>
                </TooltipProvider>
              )}
            </div>
          </div>
        </CardHeader>
        <CardContent className="space-y-6">
          {prompt.visualPreviews?.length ? <VisualPreviewGallery previews={prompt.visualPreviews} title={prompt.title} /> : null}
          <div>
            <h3 className="mb-2 font-semibold">Description</h3>
            <p className="text-muted-foreground">{prompt.description}</p>
          </div>

          <div className="flex flex-wrap gap-2">
            <div className="px-3 py-1 text-sm rounded-full bg-primary/10 text-primary">
              {prompt.category}
            </div>
            {prompt.modelType.map((model) => (
              <div
                key={model}
                className="px-3 py-1 text-sm rounded-full bg-secondary/10 text-secondary-foreground"
              >
                {model}
              </div>
            ))}
            {prompt.tags.map((tag) => (
              <div
                key={tag}
                className="px-3 py-1 text-sm rounded-full border text-muted-foreground"
              >
                {tag}
              </div>
            ))}
          </div>

          {prompt.images && prompt.images.length > 0 && (
            <div className="mt-8">
              <h3 className="text-lg font-semibold mb-4">Attached Images</h3>
              <div className="flex flex-wrap gap-4">
                {prompt.images.map((image) => (
                  <ImagePreview key={image.url} image={image} size="lg" />
                ))}
              </div>
            </div>
          )}

          <div>
            <h3 className="mb-2 font-semibold">Prompt Content</h3>
            <div className="relative p-4 rounded-lg bg-muted">
              <pre className="text-sm whitespace-pre-wrap">{prompt.content}</pre>
              <TooltipProvider>
                <Tooltip>
                  <TooltipTrigger asChild>
                    <Button
                      variant="secondary"
                      size="icon"
                      onClick={handleCopy}
                      className="absolute top-2 right-2 transition-all duration-200"
                    >
                      {isCopied ? (
                        <ClipboardDocumentCheckIcon className="w-4 h-4 text-green-500" />
                      ) : (
                        <ClipboardDocumentIcon className="w-4 h-4" />
                      )}
                    </Button>
                  </TooltipTrigger>
                  <TooltipContent>
                    <p>{isCopied ? 'Copied!' : 'Copy prompt'}</p>
                  </TooltipContent>
                </Tooltip>
              </TooltipProvider>
            </div>
          </div>

          {Array.isArray(prompt.usageTips) && prompt.usageTips.length > 0 && prompt.usageTips.some(tip => tip && tip.trim() !== '') && (
            <div>
              <h3 className="mb-2 font-semibold">Usage Tips</h3>
              <ul className="list-disc list-inside space-y-1 text-muted-foreground">
                {prompt.usageTips.filter(tip => tip && tip.trim() !== '').map((tip, idx) => (
                  <li key={idx}>{tip}</li>
                ))}
              </ul>
            </div>
          )}

          {prompt.recommendedModels && prompt.recommendedModels.length > 0 && (
            <div>
              <h3 className="mb-2 font-semibold">Recommended Models</h3>
              <div className="flex flex-wrap gap-2">
                {prompt.recommendedModels.map((model) => (
                  <div
                    key={model}
                    className="px-3 py-1 text-sm rounded-full border text-muted-foreground"
                  >
                    {model}
                  </div>
                ))}
              </div>
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
