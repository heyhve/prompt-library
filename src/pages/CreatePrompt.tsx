import { createPrompt, updatePrompt } from '@/lib/promptWrites.js';
import { useEffect, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { collection, addDoc, deleteDoc, doc, getDoc, getDocs, query, orderBy } from 'firebase/firestore';
import { useQuery } from '@tanstack/react-query';
import { db } from '@/lib/firebase';
import { useAuth } from '@/contexts/AuthContext';
import toast from 'react-hot-toast';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import { Label } from '@/components/ui/label';
import { ModelIcon } from '@/components/ModelIcon';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { AnonymousPostingHint } from '@/components/AnonymousPostingHint';
import '@/styles/model-colors.css';
import { ImageUpload } from '@/components/ImageUpload';
import { isFeatureEnabled } from '@/lib/posthog';
import { ThemeTagsField } from '@/components/ThemeTagsField';
import { VisualPreviewUpload } from '@/components/VisualPreviewUpload';
import { deletePromptPreviewFiles, preparePreviewVisibilityChange } from '@/lib/visualPreviews';
import { PromptVisualPreview } from '@/types';

const modelTypes = [
  'All AI Models',
  'ChatGPT',
  'Claude',
  'Gemini',
  'Mistral',
  'Grok',
  'LLaMA',
  'Midjourney'
];

interface CreatePromptFormData {
  title: string;
  description: string;
  content: string;
  modelType: string[];
  tags: string[];
  theme: string;
  projectId: string;
  isPublic: boolean;
  images: { url: string; name: string }[];
  isAnonymous: boolean;
}

export function CreatePrompt() {
  const navigate = useNavigate();
  const { user, loading: authLoading } = useAuth();
  const { data: projects = [] } = useQuery({ queryKey: ['projects', user?.uid], enabled: !!user && !!db, queryFn: async () => { const snapshot = await getDocs(query(collection(db!, 'users', user!.uid, 'projects'), orderBy('updatedAt', 'desc'))); return snapshot.docs.map((item) => ({ id: item.id, name: String(item.data().name ?? 'Project') })); } });
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [draftPromptId, setDraftPromptId] = useState<string>();
  const draftPromptIdRef = useRef<string>();
  const draftPromiseRef = useRef<Promise<string> | null>(null);
  const submittedRef = useRef(false);
  const [visualPreviews, setVisualPreviews] = useState<PromptVisualPreview[]>([]);
  const [isPreviewUploading, setIsPreviewUploading] = useState(false);
  const isVisibilityUpdating = isSubmitting;
  const [formData, setFormData] = useState<CreatePromptFormData>({
    title: '',
    description: '',
    content: '',
    modelType: [],
    tags: [],
    theme: '',
    projectId: '',
    isPublic: true,
    images: [],
    isAnonymous: false,
  });

  const ensureDraftPromptId = async () => {
    if (!user) throw new Error('Sign in before uploading a visual preview.');
    if (!db) throw new Error('Prompt storage is not configured.');
    if (draftPromptIdRef.current) return draftPromptIdRef.current;
    if (!draftPromiseRef.current) {
      draftPromiseRef.current = addDoc(collection(db, 'prompts'), {
        title: 'Untitled prompt draft',
        content: '',
        description: '',
        category: '',
        modelType: [],
        tags: [],
        authorId: user.uid,
        creatorId: user.uid,
        authorName: user.displayName || 'Community member',
        isPublic: false,
        isDraft: true,
        visualPreviews: [],
        createdAt: new Date(),
        updatedAt: new Date(),
      }).then((draft) => {
        draftPromptIdRef.current = draft.id;
        setDraftPromptId(draft.id);
        return draft.id;
      }).catch((error) => {
        draftPromiseRef.current = null;
        throw error;
      });
    }
    return draftPromiseRef.current;
  };

  useEffect(() => () => {
    const id = draftPromptIdRef.current;
    if (!id || submittedRef.current || !db) return;
    void (async () => {
      try {
        const draft = await getDoc(doc(db!, 'prompts', id));
        if (draft.data()?.isDraft !== true) return;
        const storedMedia = draft.data()?.visualPreviews;
        const media = (Array.isArray(storedMedia) ? storedMedia : []) as PromptVisualPreview[];
        await Promise.all(media.map((item) => deletePromptPreviewFiles([item]).catch(() => undefined)));
        await deleteDoc(doc(db!, 'prompts', id));
      } catch (error) {
        console.error('Could not clean up an unfinished prompt draft:', error);
      }
    })();
  }, []);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user || !db || isPreviewUploading || isSubmitting) return;
    if (!formData.theme) {
      toast.error('Choose a category before saving your prompt.');
      return;
    }

    try {
      setIsSubmitting(true);

      const migration = await preparePreviewVisibilityChange(visualPreviews, user.uid, formData.isPublic && !formData.isAnonymous);
      const promptData = {
        title: formData.title,
        description: formData.description,
        content: formData.content,
        category: formData.theme,
        modelType: formData.modelType,
        tags: formData.tags,
        theme: formData.theme,
        projectId: formData.projectId || null,
        isPublic: formData.isPublic,
        authorId: user.uid,
        creatorId: user.uid,
        isAnonymous: formData.isAnonymous,
        authorName: formData.isAnonymous ? 'Anonymous' : (user.displayName || 'Anonymous'),
        createdAt: new Date(),
        updatedAt: new Date(),
        upvotes: 0,
        images: formData.images,
        visualPreviews: migration.previews,
        publicX: user.show_x_as_author && !formData.isAnonymous ? user.xProfile?.username ?? null : null,
      };

      const docRef = draftPromptId ? doc(db, 'prompts', draftPromptId) : doc(collection(db, 'prompts'));
      try {
        if (draftPromptId) await updatePrompt(docRef, { ...promptData, isDraft: false });
        else await createPrompt(docRef, promptData);
      } catch (error) {
        await migration.rollbackNew();
        throw error;
      }
      submittedRef.current = true;
      await migration.cleanupOld().catch(() => toast.error('The post was saved but preview cleanup needs attention.'));
      toast.success('Prompt created successfully!');
      navigate(`/prompt/${docRef.id}`);
    } catch (error) {
      console.error('Error creating prompt:', error);
      toast.error('Failed to create prompt');
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleVisibilityChange = (isPublic: boolean) => {
    if (!isPreviewUploading && !isSubmitting) setFormData(current => ({ ...current, isPublic }));
  };

  if (authLoading) {
    return <div className="mx-auto max-w-2xl px-5 py-16 text-center text-sm text-paper-500">Checking your sign-in…</div>;
  }

  if (!user) {
    return <div className="mx-auto max-w-2xl px-5 py-16">
      <section className="rounded-md border border-paper-200 bg-paper-surface p-8 text-center">
        <h1 className="font-display text-2xl text-paper-900">Sign in to save a prompt</h1>
        <p className="mt-2 text-sm text-paper-500">Your account keeps your prompts and visual previews in your library.</p>
        <Button type="button" className="mt-5 bg-indigo-600 text-white hover:bg-indigo-700" onClick={() => navigate('/login', { state: { from: '/create' } })}>Continue to sign in</Button>
      </section>
    </div>;
  }

  return (
    <div className="container mx-auto max-w-3xl px-5 py-9 font-brand">
      <h1 className="mb-8 font-display text-4xl leading-tight text-paper-900">Create New Prompt</h1>

      {/* Ad Banner */}
      {/* <div className="mb-8">
        <AdUnit type="banner" />
      </div> */}

      <form onSubmit={handleSubmit} className="space-y-6 font-brand">
        <div className="space-y-2">
          <div className="flex justify-between items-baseline">
            <Label htmlFor="title">Title</Label>
            <span className="text-sm text-muted-foreground">(Required)</span>
          </div>
          <Input
            id="title"
            value={formData.title}
            onChange={(e) => setFormData({ ...formData, title: e.target.value })}
            required
          />
        </div>

        <div className="space-y-2">
          <div className="flex justify-between items-baseline">
            <Label htmlFor="description">Description</Label>
            <span className="text-sm text-muted-foreground">(Required)</span>
          </div>
          <Textarea
            id="description"
            value={formData.description}
            onChange={(e) => setFormData({ ...formData, description: e.target.value })}
            required
          />
        </div>

        <div className="space-y-2">
          <div className="flex justify-between items-baseline">
            <Label htmlFor="content">Prompt Content</Label>
            <span className="text-sm text-muted-foreground">(Required)</span>
          </div>
          <Textarea
            id="content"
            value={formData.content}
            onChange={(e) => setFormData({ ...formData, content: e.target.value })}
            required
            className="min-h-[200px] font-mono"
          />
        </div>

        <div className="space-y-2">
          <div className="flex justify-between items-baseline">
            <Label>Preferred AI Models</Label>
            <span className="text-sm text-muted-foreground">(Optional)</span>
          </div>
          <div className="flex flex-wrap gap-2">
            {modelTypes.map((model) => {
              const modelKey = model.toLowerCase().replace(/\s+/g, '-');
              return (
                <Button
                  key={model}
                  type="button"
                  variant="outline"
                  onClick={() => {
                    const newModelType = formData.modelType.includes(model)
                      ? formData.modelType.filter((m) => m !== model)
                      : [...formData.modelType, model];
                    setFormData({ ...formData, modelType: newModelType });
                  }}
                  className={`gap-2 ${
                    model === 'All AI Models' ? 'model-button-all-ai-models' : `model-button model-button-${modelKey}`
                  }`}
                  data-state={formData.modelType.includes(model) ? 'active' : undefined}
                >
                  <ModelIcon model={model} className={model === 'All AI Models' ? 'icon' : ''} />
                  <span>{model}</span>
                </Button>
              );
            })}
          </div>
        </div>

        <ThemeTagsField theme={formData.theme} tags={formData.tags} onThemeChange={(theme) => setFormData((current) => ({ ...current, theme }))} onTagsChange={(tags) => setFormData((current) => ({ ...current, tags }))} />
        <div className="space-y-2"><Label htmlFor="project" className="font-brand text-paper-800">Project <span className="font-normal text-paper-400">(Optional)</span></Label><Select value={formData.projectId || "__none"} onValueChange={(value) => setFormData((current) => ({ ...current, projectId: value === "__none" ? "" : value }))}><SelectTrigger id="project" className="border-paper-200 bg-paper-surface font-brand text-paper-800 focus:ring-indigo-500"><SelectValue placeholder="Choose a project" /></SelectTrigger><SelectContent className="max-h-80 border-paper-200 bg-paper-surface font-brand text-paper-800 shadow-lg"><SelectItem value="__none" className="rounded-sm font-brand focus:bg-indigo-100 focus:text-indigo-900">Uncategorized</SelectItem>{projects.map((project) => <SelectItem key={project.id} value={project.id} className="rounded-sm font-brand focus:bg-indigo-100 focus:text-indigo-900">{project.name}</SelectItem>)}</SelectContent></Select></div>
        <div className="space-y-2"><div className="flex items-baseline justify-between"><Label htmlFor="visibility" className="font-brand text-paper-800">Visibility</Label><span className="text-xs text-paper-400">(Required)</span></div><Select value={formData.isPublic ? "public" : "private"} onValueChange={(value) => void handleVisibilityChange(value === "public")} required disabled={isPreviewUploading || isVisibilityUpdating}><SelectTrigger id="visibility" aria-label="Visibility (required)" className="border-paper-200 bg-paper-surface font-brand text-paper-800 focus:ring-indigo-500 disabled:opacity-60"><SelectValue /></SelectTrigger><SelectContent className="border-paper-200 bg-paper-surface font-brand text-paper-800 shadow-lg"><SelectItem value="public" className="rounded-sm font-brand focus:bg-indigo-100 focus:text-indigo-900">Public: Shared with the community</SelectItem><SelectItem value="private" className="rounded-sm font-brand focus:bg-indigo-100 focus:text-indigo-900">Private: Visible only to you</SelectItem></SelectContent></Select>{isVisibilityUpdating && <p className="text-xs text-paper-500">Updating preview access…</p>}</div>

        {formData.isPublic && <div className="flex items-center gap-2 font-brand"><input type="checkbox" id="anonymous" checked={formData.isAnonymous} onChange={(event) => setFormData((current) => ({ ...current, isAnonymous: event.target.checked }))} className="h-4 w-4 rounded border-paper-300 accent-indigo-600"/><Label htmlFor="anonymous" className="font-brand text-paper-700">Post anonymously</Label><AnonymousPostingHint /></div>}

        {isFeatureEnabled('enable-image-upload') && (
          <div className="space-y-2">
            <Label>Images (Optional)</Label>
            <ImageUpload
              images={formData.images}
              onChange={(images) => setFormData({ ...formData, images })}
            />
          </div>
        )}

        {formData.isAnonymous && <p className="text-sm">Only you can see previews on anonymous posts.</p>}
        <VisualPreviewUpload previews={visualPreviews} onChange={setVisualPreviews} promptId={draftPromptId} onEnsurePromptId={ensureDraftPromptId} isPublic={false} onBusyChange={setIsPreviewUploading} disabled={isVisibilityUpdating} />

        <Button type="submit" disabled={isSubmitting}>
          {isSubmitting ? 'Creating...' : 'Create Prompt'}
        </Button>
      </form>
    </div>
  );
}
