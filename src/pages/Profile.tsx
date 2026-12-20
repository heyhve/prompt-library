import { readPrompt } from '@/lib/community';
import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { collection, query, where, getDocs, doc, deleteDoc, setDoc } from 'firebase/firestore';
import { db } from '@/lib/firebase';
import { useAuth } from '@/contexts/AuthContext';
import { Prompt } from '@/types';
import toast from 'react-hot-toast';
import { Button } from '@/components/ui/button';
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { PromptCard } from '@/components/PromptCard';
import { Check, Link2, Unlink } from 'lucide-react';

export function Profile() {
  const navigate = useNavigate();
  const { user, connectX, changeX, connectGoogle, disconnectX, setShowXAsAuthor } = useAuth();
  const queryClient = useQueryClient();
  const [accountAction, setAccountAction] = useState(false);

  if (!user) {
    navigate('/');
    return null;
  }

  const { data: userPrompts, isLoading: promptsLoading } = useQuery({
    queryKey: ['userPrompts', user.uid],
    queryFn: async () => {
      const q = query(collection(db!, 'prompts'), where('authorId', '==', user.uid));
      const querySnapshot = await getDocs(q);
      return querySnapshot.docs.filter((doc) => doc.data().isDraft !== true).map(doc => ({
        id: doc.id,
        ...doc.data(),
        modelType: Array.isArray(doc.data().modelType) ? doc.data().modelType : [doc.data().modelType].filter(Boolean),
        tags: doc.data().tags || [],
      })) as Prompt[];
    }
  });

  const { data: favorites, isLoading: favoritesLoading } = useQuery({
    queryKey: ["userFavorites", user.uid],
    queryFn: async () => {
      const favoritesRef = collection(db!, 'favorites', user.uid, 'prompts');
      const querySnapshot = await getDocs(favoritesRef);
      
      const favoritePrompts = await Promise.all(
        querySnapshot.docs.map(async (favoriteDoc) => {
          const data = await readPrompt(db!, favoriteDoc.id, true);
          if (!data) return null;
          return {
            id: favoriteDoc.id,
            ...data,
            modelType: Array.isArray(data.modelType) ? data.modelType : [data.modelType].filter(Boolean),
            tags: data.tags || [],
          } as Prompt;
        })
      );
      return favoritePrompts.filter((prompt): prompt is Prompt => prompt !== null);
    },
  });

  const handleFavorite = async (promptId: string, isCurrentlyFavorite: boolean) => {
    if (!user) {
      toast.error("You must be logged in to favorite prompts");
      return;
    }

    try {
      const favoriteRef = doc(db!, 'favorites', user.uid, 'prompts', promptId);
      if (isCurrentlyFavorite) {
        await deleteDoc(favoriteRef);
        queryClient.setQueryData(
          ["userFavorites", user.uid],
          (oldData: Prompt[] | undefined) => 
            oldData ? oldData.filter(prompt => prompt.id !== promptId) : []
        );
        toast.success('Removed from favorites');
      } else {
        const promptData = await readPrompt(db!, promptId, true);
        if (!promptData) {
          toast.error('Prompt not found');
          return;
        }
        
        await setDoc(favoriteRef, {
          promptId,
          timestamp: new Date(),
        });

        const newPrompt = {
          id: promptId,
          ...promptData,
          modelType: Array.isArray(promptData.modelType) 
            ? promptData.modelType 
            : [promptData.modelType].filter(Boolean),
          tags: promptData.tags || [],
        } as Prompt;

        queryClient.setQueryData(
          ["userFavorites", user.uid],
          (oldData: Prompt[] | undefined) => 
            oldData ? [...oldData, newPrompt] : [newPrompt]
        );
        
        toast.success('Added to favorites');
      }
    } catch (error) {
      console.error('Error updating favorite:', error);
      toast.error('Failed to update favorites');
      queryClient.invalidateQueries({ queryKey: ["userFavorites", user.uid] });
    }
  };

  const runAccountAction = async (action: () => Promise<void>, successMessage: string) => {
    setAccountAction(true);
    try {
      await action();
      toast.success(successMessage);
      await queryClient.invalidateQueries({ queryKey: ['public-author', user.uid] });
    } catch (error) {
      toast.error(error instanceof Error ? error.message : 'Could not update connected accounts.');
    } finally {
      setAccountAction(false);
    }
  };

  const googleConnected = user.providers?.includes('google.com') ?? false;
  const xConnected = user.providers?.includes('twitter.com') ?? false;
  const hasXUsername = !!user.xProfile?.username;

  return (
    <div className="container py-8">
      <div className="flex gap-4 items-center mb-8">
        <Avatar className="w-16 h-16">
          <AvatarImage src={user.photoURL || undefined} alt={user.displayName || ''} />
          <AvatarFallback>
            {user.displayName?.[0]?.toUpperCase() || 'U'}
          </AvatarFallback>
        </Avatar>
        <div>
          <h1 className="text-2xl font-bold">{user.displayName}</h1>
          {user.email && <p className="text-muted-foreground">{user.email}</p>}
        </div>
      </div>

      <section aria-labelledby="connected-accounts-title" className="mb-10 max-w-3xl rounded-xl border border-paper-200 bg-paper-50 p-5 sm:p-6">
        <p className="font-mono text-xs uppercase tracking-[.18em] text-paper-400">Settings</p>
        <h2 id="connected-accounts-title" className="mt-1 font-display text-2xl text-paper-900">Connected Accounts</h2>
        <p className="mt-1 text-xs text-paper-500">Manage how you sign in and which social profile is available to your public prompts.</p>

        <div className="mt-5 divide-y divide-paper-200 border-y border-paper-200">
          <div className="flex flex-wrap items-center justify-between gap-3 py-4">
            <div><p className="text-sm font-medium text-paper-900">Google</p><p className="mt-0.5 text-xs text-paper-500">{googleConnected ? 'Connected · Used for authentication' : 'Not connected'}</p></div>
            {googleConnected ? <span className="inline-flex items-center gap-1 text-xs text-paper-500"><Check className="h-3.5 w-3.5 text-indigo-600"/>Connected</span> : <Button variant="outline" size="sm" disabled={accountAction} onClick={() => void runAccountAction(connectGoogle, 'Google connected.')}><Link2 className="mr-1.5 h-3.5 w-3.5"/>Connect Google</Button>}
          </div>
          <div className="flex flex-wrap items-center justify-between gap-3 py-4">
            <div className="min-w-0"><p className="text-sm font-medium text-paper-900">X</p><p className="mt-0.5 text-xs text-paper-500">{xConnected ? <>{hasXUsername ? `@${user.xProfile?.username}` : user.xProfile?.displayName || 'Connected profile'} · Used for authentication{user.show_x_as_author ? ' and public identity' : ''}</> : 'Not connected'}</p></div>
            {xConnected ? <div className="flex gap-2"><Button variant="outline" size="sm" disabled={accountAction || !(user.providers ?? []).some((provider) => provider !== 'twitter.com')} onClick={() => void runAccountAction(changeX, 'X account changed.')} title={!(user.providers ?? []).some((provider) => provider !== 'twitter.com') ? 'Connect another sign-in method first' : 'Change connected X account'}><Link2 className="mr-1.5 h-3.5 w-3.5"/>Change</Button><Button variant="outline" size="sm" disabled={accountAction || !(user.providers ?? []).some((provider) => provider !== 'twitter.com')} onClick={() => void runAccountAction(disconnectX, 'X disconnected.')} title={!(user.providers ?? []).some((provider) => provider !== 'twitter.com') ? 'Connect another sign-in method first' : 'Disconnect X'}><Unlink className="mr-1.5 h-3.5 w-3.5"/>Disconnect</Button></div> : <Button variant="outline" size="sm" disabled={accountAction} onClick={() => void runAccountAction(connectX, 'X connected.')}><Link2 className="mr-1.5 h-3.5 w-3.5"/>Connect X</Button>}
          </div>
        </div>

        <div className="mt-6 border-t border-paper-200 pt-5">
          <h3 className="font-display text-xl text-paper-900">Public Author Identity</h3>
          <p className="mt-1 text-xs text-paper-500">Choose how your identity appears when sharing public prompts.</p>
          <div className="mt-4 flex flex-wrap items-center justify-between gap-4 rounded-md border border-paper-200 bg-paper-surface px-4 py-3">
            <div className="min-w-0"><p className="text-sm text-paper-900">Show my X profile on public prompts</p><p className="mt-1 text-xs leading-5 text-paper-500">Display your X profile instead of your default Prompt Lab author identity.</p></div>
            {hasXUsername ? <label className="inline-flex cursor-pointer items-center gap-2 text-xs text-paper-600"><input type="checkbox" checked={!!user.show_x_as_author} disabled={accountAction} onChange={(event) => void runAccountAction(() => setShowXAsAuthor(event.target.checked), event.target.checked ? 'X will appear as your public author identity.' : 'Prompt Lab identity restored.')} className="h-4 w-4 accent-indigo-600"/><span>{user.show_x_as_author ? 'On' : 'Off'}</span></label> : xConnected ? <span className="text-xs text-paper-400">Reconnect X to refresh its username</span> : <Button variant="ghost" size="sm" disabled={accountAction} onClick={() => void runAccountAction(connectX, 'X connected.')}>Connect X</Button>}
          </div>
        </div>
      </section>

      {/* Ad Banner */}
      {/* <div className="mb-8">
        <AdUnit type="banner" />
      </div> */}

      <Tabs defaultValue="prompts">
        <TabsList>
          <TabsTrigger value="prompts">My Prompts</TabsTrigger>
          <TabsTrigger value="favorites">Favorites</TabsTrigger>
        </TabsList>
        <TabsContent value="prompts">
          {promptsLoading ? (
            <div className="flex h-[200px] items-center justify-center">
              <p className="text-lg text-muted-foreground">Loading...</p>
            </div>
          ) : userPrompts?.length === 0 ? (
            <div className="flex h-[200px] flex-col items-center justify-center gap-4">
              <p className="text-lg font-semibold">
                You haven't created any prompts yet
              </p>
              <Button onClick={() => navigate('/create')}>
                Create Your First Prompt
              </Button>
            </div>
          ) : (
            <div className="grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
              {userPrompts?.map((prompt) => (
                <PromptCard
                  key={prompt.id}
                  prompt={prompt}
                  isFavorite={false}
                  onFavorite={handleFavorite}
                />
              ))}
            </div>
          )}
        </TabsContent>
        <TabsContent value="favorites">
          {favoritesLoading ? (
            <div className="flex h-[200px] items-center justify-center">
              <p className="text-lg text-muted-foreground">Loading...</p>
            </div>
          ) : favorites?.length === 0 ? (
            <div className="flex h-[200px] flex-col items-center justify-center gap-4">
              <p className="text-lg font-semibold">
                You haven't favorited any prompts yet
              </p>
              <Button onClick={() => navigate('/')}>Browse Prompts</Button>
            </div>
          ) : (
            <div className="grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
              {favorites?.map((prompt) => (
                <PromptCard
                  key={prompt.id}
                  prompt={prompt}
                  isFavorite={true}
                  onFavorite={handleFavorite}
                />
              ))}
            </div>
          )}
        </TabsContent>
      </Tabs>
    </div>
  );
}
