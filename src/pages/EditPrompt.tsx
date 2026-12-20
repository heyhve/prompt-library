import { updatePrompt, removePrompt } from '@/lib/promptWrites.js';
import { useEffect, useState } from "react";
import { useNavigate, useParams } from "react-router-dom";
import { useQuery, UseQueryOptions } from "@tanstack/react-query";
import { doc, getDoc, getDocs, collection, orderBy, query as firestoreQuery } from "firebase/firestore";
import { db } from "@/lib/firebase";
import { useAuth } from "@/contexts/AuthContext";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { toast } from "react-hot-toast";
import { Prompt } from "@/types";
import { ModelIcon } from "@/components/ModelIcon";
import { TrashIcon } from "@heroicons/react/24/outline";
import { useQueryClient } from "@tanstack/react-query";
import { AI_MODELS } from '@/lib/constants';
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
} from "@/components/ui/alert-dialog";
import { ImageUpload } from '@/components/ImageUpload';
import { isFeatureEnabled } from '@/lib/posthog';
import { ThemeTagsField } from '@/components/ThemeTagsField';
import { VisualPreviewUpload } from '@/components/VisualPreviewUpload';
import { PromptVisualPreview } from '@/types';
import { deletePromptPreviewFiles } from '@/lib/visualPreviews';
import { preparePreviewVisibilityChange } from '@/lib/visualPreviews';
import { AnonymousPostingHint } from '@/components/AnonymousPostingHint';

export function EditPrompt() {
  const { id } = useParams();
  const navigate = useNavigate();
  const { user } = useAuth();
  const queryClient = useQueryClient();
  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [content, setContent] = useState("");
  const [selectedModels, setSelectedModels] = useState<string[]>([]);
  const [tags, setTags] = useState<string[]>([]);
  const [theme, setTheme] = useState("");
  const [projectId, setProjectId] = useState("");
  const [isPublic, setIsPublic] = useState(true);
  const [isDeleteDialogOpen, setIsDeleteDialogOpen] = useState(false);
  const [images, setImages] = useState<{ url: string; name: string }[]>([]);
  const [visualPreviews, setVisualPreviews] = useState<PromptVisualPreview[]>([]);
  const [isPreviewUploading, setIsPreviewUploading] = useState(false);
  const [isVisibilityUpdating, setIsVisibilityUpdating] = useState(false);
  const [isAnonymous, setIsAnonymous] = useState(false);

  const queryOptions: UseQueryOptions<Prompt, Error> = {
    queryKey: ["prompt", id],
    queryFn: async () => {
      if (!id) throw new Error("No prompt ID provided");
      if (!db) throw new Error("Database unavailable");
      const docRef = doc(db, "prompts", id);
      const docSnap = await getDoc(docRef);
      if (!docSnap.exists()) {
        throw new Error("Prompt not found");
      }
      const data = docSnap.data();
      return {
        id: docSnap.id,
        ...data,
        createdAt: data.createdAt?.toDate() || new Date(),
        updatedAt: data.updatedAt?.toDate() || new Date(),
      } as Prompt;
    },
    enabled: !!id,
    retry: false
  };

  const { data: prompt, isLoading, error } = useQuery(queryOptions);
  const { data: projects = [] } = useQuery({ queryKey: ["projects", user?.uid], enabled: !!user && !!db, queryFn: async () => { const snapshot = await getDocs(firestoreQuery(collection(db!, "users", user!.uid, "projects"), orderBy("updatedAt", "desc"))); return snapshot.docs.map((item) => ({ id: item.id, name: String(item.data().name ?? "Project") })); } });

  useEffect(() => {
    // Check if user is logged in
    if (!user) {
      toast.error("Please log in to edit prompts");
      navigate("/");
      return;
    }

    if (error) {
      toast.error(error.message);
      navigate("/");
      return;
    }

    // Check if user has permission to edit this prompt
    if (prompt && user.role !== 'admin' && prompt.authorId !== user.uid) {
      toast.error("You don't have permission to edit this prompt");
      navigate(`/prompt/${id}`);
      return;
    }

    if (prompt) {
      setTitle(prompt.title);
      setDescription(prompt.description);
      setContent(prompt.content);
      setSelectedModels(prompt.modelType || []);
      setTags(Array.isArray(prompt.tags) ? prompt.tags : []);
      setTheme(prompt.theme || prompt.category || "");
      setProjectId(prompt.projectId || "");
      setIsPublic(prompt.isPublic !== false);
      setImages(prompt.images || []);
      setVisualPreviews(Array.isArray(prompt.visualPreviews) ? prompt.visualPreviews : []);
      setIsAnonymous(prompt.isAnonymous === true || prompt.authorName === 'Anonymous');
    }
  }, [prompt, user, navigate, id]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user || !id || !prompt || !db || isPreviewUploading || isVisibilityUpdating) return;
    if (!theme) {
      toast.error("Choose a category before saving your prompt.");
      return;
    }

    // Check permissions before submitting
    if (prompt.authorId !== user.uid && user.role !== 'admin') {
      toast.error("You don't have permission to edit this prompt");
      return;
    }

    try {
      const promptRef = doc(db, "prompts", id);
      setIsVisibilityUpdating(true);
      const migration = await preparePreviewVisibilityChange(visualPreviews, prompt.authorId, isPublic && !isAnonymous);
      try {
        await updatePrompt(promptRef, {
        title,
        description,
        content,
        category: theme,
        modelType: selectedModels,
        tags,
        theme,
        projectId: projectId || null,
        isPublic,
        images,
        visualPreviews: migration.previews,
        publicX: !isAnonymous && user.show_x_as_author && user.uid === prompt.authorId ? user.xProfile?.username ?? null : null,
        isAnonymous,
        authorName: isAnonymous ? 'Anonymous' : (user.displayName || 'Anonymous'),
        updatedAt: new Date(),
        });
      } catch (error) {
        await migration.rollbackNew();
        throw error;
      }
      setVisualPreviews(migration.previews);
      await migration.cleanupOld().catch(() => toast.error('Preview cleanup failed. An old file may still be accessible.'));

      // Invalidate both the specific prompt query and the prompts list
      queryClient.invalidateQueries({ queryKey: ["prompt", id] });
      queryClient.invalidateQueries({ queryKey: ["prompts"] });

      toast.success("Prompt updated successfully!");
      navigate(`/prompt/${id}`);
    } catch (error) {
      console.error("Error updating prompt:", error);
      toast.error("Failed to update prompt");
    } finally {
      setIsVisibilityUpdating(false);
    }
  };

  const handleVisibilityChange = (value: boolean) => {
    if (!isPreviewUploading && !isVisibilityUpdating) setIsPublic(value);
  };

  const handleDelete = async () => {
    if (!user || !id || !prompt || !db || isPreviewUploading || isVisibilityUpdating) return;

    // Check permissions
    if (user.role !== 'admin' && prompt.authorId !== user.uid) {
      toast.error("You don't have permission to delete this prompt");
      return;
    }

    try {
      await deletePromptPreviewFiles(prompt.visualPreviews || []);
      await removePrompt(doc(db, 'prompts', id));
      // Invalidate queries
      queryClient.invalidateQueries({ queryKey: ["prompt", id] });
      queryClient.invalidateQueries({ queryKey: ["prompts"] });

      toast.success("Prompt deleted successfully");
      navigate("/"); // Navigate back to home after deletion
    } catch (error) {
      console.error("Error deleting prompt:", error);
      toast.error("Failed to delete prompt");
    }
  };

  if (!user) {
    return null;
  }

  if (isLoading) {
    return (
      <div className="flex h-[50vh] items-center justify-center">
        <p className="text-lg text-muted-foreground">Loading...</p>
      </div>
    );
  }

  if (!prompt || (user.role !== 'admin' && prompt.authorId !== user.uid)) {
    return null;
  }


  return (
    <div className="container mx-auto max-w-3xl px-5 py-9 font-brand">
      <div className="mb-8">
        <h1 className="font-display text-4xl leading-tight text-paper-900">Edit Prompt</h1>
        <p className="mt-2 font-brand text-sm text-paper-500">Update your AI prompt</p>
      </div>

      <form onSubmit={handleSubmit} className="space-y-6 font-brand">
        <div className="space-y-2">
          <Label htmlFor="title">Title</Label>
          <Input
            id="title"
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            required
          />
        </div>

        <div className="space-y-2">
          <Label htmlFor="description">Description</Label>
          <Textarea
            id="description"
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            required
          />
        </div>

        <div className="space-y-2">
          <Label htmlFor="content">Prompt Content</Label>
          <Textarea
            id="content"
            value={content}
            onChange={(e) => setContent(e.target.value)}
            required
            className="min-h-[200px] font-mono"
          />
        </div>

        <div className="grid gap-4 sm:grid-cols-2">
        <ThemeTagsField theme={theme} tags={tags} onThemeChange={setTheme} onTagsChange={setTags} />
        <div className="space-y-2"><Label htmlFor="project" className="font-brand text-paper-800">Project <span className="font-normal text-paper-400">(Optional)</span></Label><Select value={projectId || "__none"} onValueChange={(value) => setProjectId(value === "__none" ? "" : value)}><SelectTrigger id="project" className="border-paper-200 bg-paper-surface font-brand text-paper-800 focus:ring-indigo-500"><SelectValue placeholder="Choose a project" /></SelectTrigger><SelectContent className="max-h-80 border-paper-200 bg-paper-surface font-brand text-paper-800 shadow-lg"><SelectItem value="__none" className="rounded-sm font-brand focus:bg-indigo-100 focus:text-indigo-900">Uncategorized</SelectItem>{projects.map((project) => <SelectItem key={project.id} value={project.id} className="rounded-sm font-brand focus:bg-indigo-100 focus:text-indigo-900">{project.name}</SelectItem>)}</SelectContent></Select></div>
        <div className="space-y-2"><div className="flex items-baseline justify-between"><Label htmlFor="visibility" className="font-brand text-paper-800">Visibility</Label><span className="text-xs text-paper-400">(Required)</span></div><Select value={isPublic ? "public" : "private"} onValueChange={(value) => void handleVisibilityChange(value === "public")} required disabled={isPreviewUploading || isVisibilityUpdating}><SelectTrigger id="visibility" aria-label="Visibility (required)" className="border-paper-200 bg-paper-surface font-brand text-paper-800 focus:ring-indigo-500 disabled:opacity-60"><SelectValue /></SelectTrigger><SelectContent className="border-paper-200 bg-paper-surface font-brand text-paper-800 shadow-lg"><SelectItem value="public" className="rounded-sm font-brand focus:bg-indigo-100 focus:text-indigo-900">Public: Shared with the community</SelectItem><SelectItem value="private" className="rounded-sm font-brand focus:bg-indigo-100 focus:text-indigo-900">Private: Visible only to you</SelectItem></SelectContent></Select>{isVisibilityUpdating && <p className="text-xs text-paper-500">Updating preview access…</p>}</div>

        {isPublic && <div className="flex items-center gap-2 font-brand"><input type="checkbox" id="anonymous" checked={isAnonymous} onChange={(event) => setIsAnonymous(event.target.checked)} className="h-4 w-4 rounded border-paper-300 accent-indigo-600"/><Label htmlFor="anonymous" className="font-brand text-paper-700">Post anonymously</Label><AnonymousPostingHint /></div>}

          <div className="space-y-2">
            <Label htmlFor="modelTypes">Preferred AI Models</Label>
            <Select
              value={selectedModels.join(',')}
              onValueChange={(value: string) => setSelectedModels(value.split(','))}
            >
              <SelectTrigger className="border-paper-200 bg-paper-surface font-brand text-paper-800 focus:ring-indigo-500">
                <SelectValue placeholder="Select AI models" />
              </SelectTrigger>
              <SelectContent className="max-h-80 border-paper-200 bg-paper-surface font-brand text-paper-800 shadow-lg">
                {AI_MODELS.map((model) => (
                  <SelectItem key={model} value={model} className="rounded-sm font-brand focus:bg-indigo-100 focus:text-indigo-900">
                    <div className="flex gap-2 items-center">
                      <ModelIcon model={model} className="w-4 h-4" />
                      {model}
                    </div>
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
        </div>

        {isFeatureEnabled('enable-image-upload') && (
          <div className="space-y-2">
            <Label>Images</Label>
            <ImageUpload
              images={images}
              onChange={setImages}
            />
          </div>
        )}

        {isAnonymous && <p className="text-sm">Only you can see previews on anonymous posts.</p>}
        <VisualPreviewUpload previews={visualPreviews} onChange={setVisualPreviews} promptId={prompt.id} isPublic={false} onBusyChange={setIsPreviewUploading} disabled={isVisibilityUpdating} />

        <div className="flex justify-between items-center">
          <AlertDialog open={isDeleteDialogOpen} onOpenChange={setIsDeleteDialogOpen}>
            <AlertDialogTrigger asChild>
              <Button
                type="button"
                variant="destructive"
                className="flex gap-2 items-center"
              >
                <TrashIcon className="w-4 h-4" />
                Delete
              </Button>
            </AlertDialogTrigger>
            <AlertDialogContent>
              <AlertDialogHeader>
                <AlertDialogTitle>Are you sure?</AlertDialogTitle>
                <AlertDialogDescription>
                  This action cannot be undone. This will permanently delete the prompt
                  "{prompt?.title}".
                </AlertDialogDescription>
              </AlertDialogHeader>
              <AlertDialogFooter>
                <AlertDialogCancel>Cancel</AlertDialogCancel>
                <AlertDialogAction
                  onClick={handleDelete}
                  className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
                >
                  Delete
                </AlertDialogAction>
              </AlertDialogFooter>
            </AlertDialogContent>
          </AlertDialog>

          <div className="flex gap-4">
            <Button
              type="button"
              variant="outline"
              onClick={() => navigate(`/prompt/${id}`)}
            >
              Cancel
            </Button>
            <Button type="submit">Update Prompt</Button>
          </div>
        </div>
      </form>
    </div>
  );
}
