import { updatePrompt } from '@/lib/promptWrites.js';
import { useEffect, useRef, useState } from 'react';
import { ArrowDown, ArrowUp, Check, ImagePlus, LoaderCircle, Star, Trash2, Upload } from 'lucide-react';
import toast from 'react-hot-toast';
import { Button } from '@/components/ui/button';
import { PromptPreviewAsset } from '@/components/PromptPreviewAsset';
import { auth, db } from '@/lib/firebase';
import { deletePromptPreview, deletePromptPreviewFiles, MAX_VISUAL_PREVIEWS, uploadPromptPreview, validateVisualPreview } from '@/lib/visualPreviews';
import type { PromptVisualPreview } from '@/types';
import { doc } from 'firebase/firestore';

interface VisualPreviewUploadProps {
  promptId?: string;
  onEnsurePromptId?: () => Promise<string>;
  previews: PromptVisualPreview[];
  onChange: (previews: PromptVisualPreview[]) => void;
  isPublic?: boolean;
  onBusyChange?: (busy: boolean) => void;
  disabled?: boolean;
}

function reorder(previews: PromptVisualPreview[]): PromptVisualPreview[] {
  return previews.map((preview, index) => ({ ...preview, order: index, isPrimary: index === 0 }));
}

export function VisualPreviewUpload({ promptId, onEnsurePromptId, previews, onChange, isPublic = true, onBusyChange, disabled = false }: VisualPreviewUploadProps) {
  const inputRef = useRef<HTMLInputElement>(null);
  const [resolvedPromptId, setResolvedPromptId] = useState(promptId);
  const [isDragging, setIsDragging] = useState(false);
  const [isUploading, setIsUploading] = useState(false);
  const [progress, setProgress] = useState(0);
  const [activeFile, setActiveFile] = useState('');

  useEffect(() => { if (promptId) setResolvedPromptId(promptId); }, [promptId]);

  const persist = async (targetPromptId: string, next: PromptVisualPreview[]) => {
    if (!db) throw new Error('Prompt storage is not configured.');
    await updatePrompt(doc(db, 'prompts', targetPromptId), { visualPreviews: next, updatedAt: new Date() });
    onChange(next);
  };

  const handleFiles = async (selected: FileList | File[]) => {
    if (disabled) return;
    const files = Array.from(selected);
    if (!files.length) return;
    let remaining = [...previews].sort((a, b) => a.order - b.order);
    const availableSlots = MAX_VISUAL_PREVIEWS - remaining.length;
    if (files.length > availableSlots) {
      toast.error(`You can add up to ${MAX_VISUAL_PREVIEWS} previews per prompt.`);
      return;
    }
    for (const file of files) {
      const error = validateVisualPreview(file, remaining.length);
      if (error) {
        toast.error(`${file.name}: ${error}`);
        return;
      }
    }
    if (!auth?.currentUser) {
      toast.error('Sign in before uploading a visual preview.');
      return;
    }
    setIsUploading(true);
    onBusyChange?.(true);
    setProgress(0);
    let targetPromptId = resolvedPromptId;
    try {
      if (!targetPromptId && onEnsurePromptId) targetPromptId = await onEnsurePromptId();
      if (!targetPromptId) throw new Error('Could not prepare this prompt for media uploads.');
      setResolvedPromptId(targetPromptId);
      for (let index = 0; index < files.length; index += 1) {
        const file = files[index];
        setActiveFile(file.name);
        const media = await uploadPromptPreview(file, auth.currentUser.uid, targetPromptId, remaining.length, isPublic, (fileProgress) => {
          setProgress(Math.round(((index + fileProgress / 100) / files.length) * 100));
        });
        const next = reorder([...remaining, media]);
        try {
          await persist(targetPromptId, next);
          remaining = next;
        } catch (error) {
          await deletePromptPreview(media).catch(() => undefined);
          throw error;
        }
      }
      toast.success(files.length === 1 ? 'Visual preview added.' : 'Visual previews added.');
    } catch (error) {
      console.error('Visual preview upload failed:', error);
      toast.error(error instanceof Error ? error.message : 'Visual preview upload failed. Try again.');
    } finally {
      setIsUploading(false);
      onBusyChange?.(false);
      setProgress(0);
      setActiveFile('');
      if (inputRef.current) inputRef.current.value = '';
    }
  };

  const updateOrder = async (index: number, offset: number) => {
    const targetPromptId = resolvedPromptId;
    if (!targetPromptId || index + offset < 0 || index + offset >= previews.length) return;
    const next = [...previews].sort((a, b) => a.order - b.order);
    const [item] = next.splice(index, 1);
    next.splice(index + offset, 0, item);
    try { await persist(targetPromptId, reorder(next)); }
    catch (error) { toast.error(error instanceof Error ? error.message : 'Could not reorder previews.'); }
  };

  const remove = async (index: number) => {
    const targetPromptId = resolvedPromptId;
    const current = [...previews].sort((a, b) => a.order - b.order);
    const [removed] = current.splice(index, 1);
    if (!targetPromptId || !removed) return;
    try {
      await persist(targetPromptId, reorder(current));
      await deletePromptPreviewFiles([removed]);
      toast.success('Visual preview removed.');
    } catch (error) {
      console.error('Visual preview removal failed:', error);
      toast.error(error instanceof Error ? error.message : 'Could not remove this preview.');
    }
  };

  const dropFiles = (event: React.DragEvent<HTMLDivElement>) => {
    event.preventDefault();
    setIsDragging(false);
    void handleFiles(event.dataTransfer.files);
  };

  return <section aria-labelledby="visual-preview-title" className="space-y-3 rounded-md border border-paper-200 bg-paper-50 p-4 font-brand">
    <div className="font-brand"><h3 id="visual-preview-title" className="font-display text-xl text-paper-900">Visual Preview <span className="font-brand text-xs text-paper-400">(Optional)</span></h3><p className="mt-1 text-xs text-paper-500">Show the community what this prompt can create.</p></div>
    <input ref={inputRef} type="file" multiple accept=".jpg,.jpeg,.png,.webp,.mp4,.webm,image/jpeg,image/png,image/webp,video/mp4,video/webm" className="sr-only" onChange={(event) => { if (event.currentTarget.files) void handleFiles(event.currentTarget.files); }} />
    {previews.length > 0 && <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-5">{[...previews].sort((a, b) => a.order - b.order).map((media, index) => <div key={media.id} className={`overflow-hidden rounded-md border bg-paper-surface ${media.isPrimary ? 'border-indigo-300' : 'border-paper-200'}`}>
      <div className="relative aspect-video"><PromptPreviewAsset media={media} thumbnail className="h-full w-full"/><button type="button" onClick={() => void remove(index)} disabled={isUploading || disabled} aria-label={`Remove ${media.fileName}`} className="absolute right-1.5 top-1.5 flex h-7 w-7 items-center justify-center rounded-full border border-red-200 bg-white text-red-600 shadow-sm transition hover:bg-red-50 disabled:opacity-50"><Trash2 className="h-3.5 w-3.5"/></button>{media.isPrimary && <span className="absolute bottom-1.5 left-1.5 flex items-center gap-1 rounded bg-indigo-600 px-1.5 py-1 text-xs text-white"><Star className="h-3 w-3 fill-current"/>Primary</span>}</div>
      <p className="truncate px-2 pt-2 text-xs text-paper-600" title={media.fileName}>{media.fileName}</p>
      <div className="flex flex-wrap items-center gap-1 px-2 pb-2 pt-1"><Button type="button" variant="ghost" size="sm" disabled={isUploading || disabled || index === 0} onClick={() => void updateOrder(index, -1)} aria-label="Move preview earlier" className="h-8 w-8 shrink-0 p-0"><ArrowUp className="h-3.5 w-3.5"/></Button><Button type="button" variant="ghost" size="sm" disabled={isUploading || disabled || index === previews.length - 1} onClick={() => void updateOrder(index, 1)} aria-label="Move preview later" className="h-8 w-8 shrink-0 p-0"><ArrowDown className="h-3.5 w-3.5"/></Button>{!media.isPrimary && <Button type="button" variant="outline" size="sm" disabled={isUploading || disabled} onClick={() => void updateOrder(index, -index)} className="h-8 min-w-[7rem] flex-1 justify-center gap-1 whitespace-nowrap border-paper-200 bg-paper-surface px-2 text-xs text-paper-700 hover:bg-indigo-50 hover:text-indigo-700"><Check className="h-3.5 w-3.5 shrink-0"/>Make primary</Button>}</div>
    </div>)}</div>}
    {previews.length < MAX_VISUAL_PREVIEWS && <div onDragEnter={(event) => { event.preventDefault(); setIsDragging(true); }} onDragOver={(event) => event.preventDefault()} onDragLeave={(event) => { if (!event.relatedTarget || !event.currentTarget.contains(event.relatedTarget as Node)) setIsDragging(false); }} onDrop={dropFiles} className={`rounded-md border border-dashed px-4 py-6 text-center transition ${isDragging ? 'border-indigo-400 bg-indigo-50' : 'border-paper-300 bg-paper-surface'}`}>
      <ImagePlus className="mx-auto h-5 w-5 text-indigo-600"/><p className="mt-2 text-xs text-paper-700">Drop images or videos here</p><p className="mt-1 text-xs text-paper-500">JPG, PNG, WebP, MP4, WebM · Up to 20 MB each · {previews.length}/{MAX_VISUAL_PREVIEWS}</p>
      <Button type="button" variant="outline" size="sm" disabled={isUploading || disabled} onClick={() => inputRef.current?.click()} className="mt-3"><Upload className="mr-1.5 h-3.5 w-3.5"/>Browse files</Button>
    </div>}
    {isUploading && <div aria-live="polite" className="space-y-1.5"><div className="h-1.5 overflow-hidden rounded-full bg-paper-200"><div className="h-full bg-indigo-600 transition-all" style={{ width: `${progress}%` }}/></div><p className="flex items-center gap-1.5 text-xs text-paper-500"><LoaderCircle className="h-3 w-3 animate-spin"/>Uploading {activeFile} · {progress}%</p></div>}
  </section>;
}
