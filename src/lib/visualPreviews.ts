import { deleteObject, getBlob, getStorage, ref } from 'firebase/storage';
import { auth } from '@/lib/firebase';
import { supabasePreviewStorage } from '@/lib/supabase';
import type { PromptVisualPreview } from '@/types';

const firebaseStorage = auth ? getStorage(auth.app) : null;

export const MAX_VISUAL_PREVIEWS = 5;
const MAX_VISUAL_PREVIEW_SIZE = 20 * 1024 * 1024;
const VISUAL_PREVIEW_MIME_TYPES = ['image/jpeg', 'image/png', 'image/webp', 'video/mp4', 'video/webm'];
const PUBLIC_PREVIEW_BUCKET = 'prompt-previews-public';
const PRIVATE_PREVIEW_BUCKET = 'prompt-previews-private';

export function validateVisualPreview(file: File, currentCount: number): string | null {
  if (currentCount >= MAX_VISUAL_PREVIEWS) return `You can add up to ${MAX_VISUAL_PREVIEWS} previews per prompt.`;
  if (!VISUAL_PREVIEW_MIME_TYPES.includes(file.type)) return 'Use a JPG, PNG, WebP, MP4, or WebM file.';
  if (file.size > MAX_VISUAL_PREVIEW_SIZE) return 'Each preview must be 20 MB or smaller.';
  return null;
}

function extensionFor(file: File): string {
  const extensions: Record<string, string> = {
    'image/jpeg': 'jpg', 'image/png': 'png', 'image/webp': 'webp',
    'video/mp4': 'mp4', 'video/webm': 'webm',
  };
  return extensions[file.type] || 'bin';
}

function createPreviewMetadata(file: File, uid: string, promptId: string, order: number, isPublic = true, id = crypto.randomUUID()): PromptVisualPreview {
  const storageBucket = isPublic ? PUBLIC_PREVIEW_BUCKET : PRIVATE_PREVIEW_BUCKET;
  const storagePath = `${uid}/${promptId}/${id}.${extensionFor(file)}`;
  return {
    id,
    promptId,
    storageProvider: 'supabase',
    storageBucket,
    storagePath,
    thumbnailStorageBucket: storageBucket,
    thumbnailStoragePath: `${uid}/${promptId}/thumbnails/${id}.jpg`,
    mediaType: file.type.startsWith('video/') ? 'video' : 'image',
    fileName: file.name,
    fileSize: file.size,
    mimeType: file.type,
    order,
    isPrimary: order === 0,
    createdAt: new Date().toISOString(),
  };
}

async function generateVisualThumbnail(file: File): Promise<Blob | null> {
  if (typeof document === 'undefined') return null;
  if (file.type.startsWith('image/')) {
    try {
      const bitmap = await createImageBitmap(file);
      const scale = Math.min(1, 640 / bitmap.width);
      const canvas = document.createElement('canvas');
      canvas.width = Math.round(bitmap.width * scale);
      canvas.height = Math.round(bitmap.height * scale);
      const context = canvas.getContext('2d');
      if (!context) { bitmap.close(); return null; }
      context.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
      bitmap.close();
      return await new Promise((resolve) => canvas.toBlob(resolve, 'image/jpeg', 0.82));
    } catch { return null; }
  }
  const video = document.createElement('video');
  const objectUrl = URL.createObjectURL(file);
  video.muted = true;
  video.playsInline = true;
  video.preload = 'metadata';
  video.src = objectUrl;
  return new Promise((resolve) => {
    let finished = false;
    const cleanup = (poster: Blob | null) => {
      if (finished) return;
      finished = true;
      window.clearTimeout(timeout);
      video.removeAttribute('src');
      video.load();
      URL.revokeObjectURL(objectUrl);
      resolve(poster);
    };
    const timeout = window.setTimeout(() => cleanup(null), 8000);
    video.addEventListener('loadeddata', () => {
      if (!video.videoWidth || !video.videoHeight) return cleanup(null);
      const scale = Math.min(1, 640 / video.videoWidth);
      const canvas = document.createElement('canvas');
      canvas.width = Math.round(video.videoWidth * scale);
      canvas.height = Math.round(video.videoHeight * scale);
      const context = canvas.getContext('2d');
      if (!context) return cleanup(null);
      context.drawImage(video, 0, 0, canvas.width, canvas.height);
      canvas.toBlob(cleanup, 'image/jpeg', 0.78);
    }, { once: true });
    video.addEventListener('error', () => cleanup(null), { once: true });
  });
}

function uploadWithProgress(bucket: string, path: string, file: Blob, onProgress?: (progress: number) => void): Promise<void> {
  const baseUrl = import.meta.env.VITE_SUPABASE_URL;
  const anonKey = import.meta.env.VITE_SUPABASE_ANON_KEY;
  if (!baseUrl || !anonKey || !auth?.currentUser) return Promise.reject(new Error('Supabase Storage needs its public project settings and an active Firebase session.'));
  const encodedPath = path.split('/').map(encodeURIComponent).join('/');
  return new Promise((resolve, reject) => {
    void auth!.currentUser!.getIdToken().then((token) => {
      const xhr = new XMLHttpRequest();
      xhr.open('POST', `${baseUrl.replace(/\/$/, '')}/storage/v1/object/${bucket}/${encodedPath}`);
      xhr.setRequestHeader('apikey', anonKey);
      xhr.setRequestHeader('Authorization', `Bearer ${token}`);
      xhr.setRequestHeader('Content-Type', file.type || 'application/octet-stream');
      xhr.setRequestHeader('cache-control', 'max-age=3600');
      xhr.setRequestHeader('x-upsert', 'false');
      xhr.upload.onprogress = (event) => {
        if (event.lengthComputable) onProgress?.(event.total ? event.loaded / event.total * 100 : 0);
      };
      xhr.onerror = () => reject(new Error('Network error while uploading the preview.'));
      xhr.onabort = () => reject(new Error('Preview upload was cancelled.'));
      xhr.onload = () => {
        if (xhr.status >= 200 && xhr.status < 300) resolve();
        else {
          let message = 'Supabase Storage rejected the upload.';
          try {
            const payload = JSON.parse(xhr.responseText) as { message?: string; error?: string; error_description?: string };
            message = payload.message || payload.error_description || payload.error || message;
          } catch { /* Keep the safe fallback message. */ }
          reject(new Error(message));
        }
      };
      xhr.send(file);
    }).catch(() => reject(new Error('Could not authenticate this upload. Please sign in again.')));
  });
}

function isSupabasePreview(media: PromptVisualPreview): boolean {
  return media.storageProvider === 'supabase' || !!media.storageBucket;
}

export async function uploadPromptPreview(file: File, uid: string, promptId: string, order: number, isPublic = true, onProgress?: (progress: number) => void): Promise<PromptVisualPreview> {
  if (!auth?.currentUser || auth.currentUser.uid !== uid) throw new Error('You can only upload previews to your own prompt.');
  if (!supabasePreviewStorage) throw new Error('Set VITE_SUPABASE_URL and VITE_SUPABASE_ANON_KEY to enable preview uploads.');
  const media = createPreviewMetadata(file, uid, promptId, order, isPublic);
  try {
    await uploadWithProgress(media.storageBucket!, media.storagePath, file, (progress) => onProgress?.(progress * 0.85));
    const thumbnail = await generateVisualThumbnail(file).catch(() => null);
    if (thumbnail && media.thumbnailStoragePath) {
      await uploadWithProgress(media.thumbnailStorageBucket!, media.thumbnailStoragePath, thumbnail, (progress) => onProgress?.(85 + progress * 0.15))
        .catch(async (error) => {
          await deleteSupabaseFile(media.storageBucket!, media.thumbnailStoragePath!).catch(() => undefined);
          console.warn('Preview uploaded without a thumbnail:', error);
          delete media.thumbnailStoragePath;
          delete media.thumbnailStorageBucket;
        });
    }
    onProgress?.(100);
    return media;
  } catch (error) {
    await deletePromptPreviewFiles([media]).catch(() => undefined);
    throw error;
  }
}

async function deleteSupabaseFile(bucket: string, path: string): Promise<void> {
  if (!supabasePreviewStorage) throw new Error('Supabase Storage is not configured.');
  const { error } = await supabasePreviewStorage.storage.from(bucket).remove([path]);
  if (error) throw new Error(error.message);
}

async function readPreviewFile(media: PromptVisualPreview, path: string, bucket?: string): Promise<Blob> {
  if (isSupabasePreview(media)) {
    if (!supabasePreviewStorage) throw new Error('Supabase Storage is not configured.');
    const sourceBucket = bucket || media.storageBucket;
    if (!sourceBucket) throw new Error('Preview storage bucket is missing.');
    let url: string;
    if (sourceBucket === PUBLIC_PREVIEW_BUCKET) {
      url = supabasePreviewStorage.storage.from(sourceBucket).getPublicUrl(path).data.publicUrl;
    } else {
      const { data, error } = await supabasePreviewStorage.storage.from(sourceBucket).createSignedUrl(path, 20 * 60);
      if (error || !data?.signedUrl) throw new Error(error?.message || 'Could not open this preview to update its visibility.');
      url = data.signedUrl;
    }
    const response = await fetch(url);
    if (!response.ok) throw new Error('Could not read a preview to update its visibility.');
    return response.blob();
  }
  if (!firebaseStorage || !auth?.currentUser) throw new Error('Sign in again before changing preview visibility.');
  return getBlob(ref(firebaseStorage, path));
}

export async function preparePreviewVisibilityChange(previews: PromptVisualPreview[], uid: string, isPublic: boolean) {
  const targetBucket = isPublic ? PUBLIC_PREVIEW_BUCKET : PRIVATE_PREVIEW_BUCKET;
  const copiedFiles: Array<{ bucket: string; path: string }> = [];
  const oldFiles: Array<{ media: PromptVisualPreview; path: string; bucket?: string }> = [];
  const nextPreviews: PromptVisualPreview[] = [];

  try {
    for (const media of previews) {
      const next = { ...media, storageProvider: 'supabase' as const };
      const sourceBucket = media.storageBucket;
      const needsMediaMove = !isSupabasePreview(media) || sourceBucket !== targetBucket;
      const needsThumbnailMove = !!media.thumbnailStoragePath && (!isSupabasePreview(media) || (media.thumbnailStorageBucket || sourceBucket) !== targetBucket);
      const extension = media.storagePath.split('.').pop()?.toLowerCase() || 'bin';
      const nextMediaPath = `${uid}/${media.promptId}/${media.id}.${extension}`;

      if (needsMediaMove) {
        if (!supabasePreviewStorage) throw new Error('Supabase Storage is not configured.');
        const blob = await readPreviewFile(media, media.storagePath, sourceBucket);
        await uploadWithProgress(targetBucket, nextMediaPath, blob);
        copiedFiles.push({ bucket: targetBucket, path: nextMediaPath });
        oldFiles.push({ media, path: media.storagePath, bucket: sourceBucket });
        next.storagePath = nextMediaPath;
      }
      if (needsThumbnailMove && media.thumbnailStoragePath) {
        if (!supabasePreviewStorage) throw new Error('Supabase Storage is not configured.');
        const blob = await readPreviewFile(media, media.thumbnailStoragePath, media.thumbnailStorageBucket || sourceBucket);
        const nextThumbnailPath = `${uid}/${media.promptId}/thumbnails/${media.id}.jpg`;
        await uploadWithProgress(targetBucket, nextThumbnailPath, blob);
        copiedFiles.push({ bucket: targetBucket, path: nextThumbnailPath });
        oldFiles.push({ media, path: media.thumbnailStoragePath, bucket: media.thumbnailStorageBucket || sourceBucket });
        next.thumbnailStoragePath = nextThumbnailPath;
      }
      next.storageBucket = targetBucket;
      if (media.thumbnailStoragePath) next.thumbnailStorageBucket = targetBucket;
      nextPreviews.push(next);
    }
  } catch (error) {
    await Promise.all(copiedFiles.map(({ bucket, path }) => deleteSupabaseFile(bucket, path).catch(() => undefined)));
    throw error;
  }

  return {
    previews: nextPreviews,
    cleanupOld: async () => Promise.all(oldFiles.map(({ media, path, bucket }) => deletePreviewFile(media, path, bucket))),
    rollbackNew: async () => Promise.all(copiedFiles.map(({ bucket, path }) => deleteSupabaseFile(bucket, path))),
  };
}

export async function getPrivatePreviewObjectUrl(storagePath: string, media?: PromptVisualPreview, thumbnail = false): Promise<string> {
  if (media && isSupabasePreview(media)) {
    if (!supabasePreviewStorage) throw new Error('Supabase Storage is not configured.');
    const bucket = thumbnail ? (media.thumbnailStorageBucket || media.storageBucket) : media.storageBucket;
    if (!bucket) throw new Error('Preview storage bucket is missing.');
    if (bucket === PUBLIC_PREVIEW_BUCKET) {
      return supabasePreviewStorage.storage.from(bucket).getPublicUrl(storagePath).data.publicUrl;
    }
    const { data, error } = await supabasePreviewStorage.storage.from(bucket).createSignedUrl(storagePath, 20 * 60);
    if (error || !data?.signedUrl) throw new Error(error?.message || 'Could not open this private preview.');
    return data.signedUrl;
  }
  if (!firebaseStorage) throw new Error('Firebase Storage is not configured.');
  const blob = await getBlob(ref(firebaseStorage, storagePath));
  return URL.createObjectURL(blob);
}

async function deletePreviewFile(media: PromptVisualPreview, path: string, bucket?: string): Promise<void> {
  if (isSupabasePreview(media)) {
    if (!bucket) throw new Error('Preview storage bucket is missing.');
    await deleteSupabaseFile(bucket, path);
    return;
  }
  if (!firebaseStorage || !auth?.currentUser) throw new Error('Firebase Storage is not configured or you are signed out.');
  if (!path.startsWith('prompt-previews/')) throw new Error('Invalid visual preview path.');
  await deleteObject(ref(firebaseStorage, path));
}

export async function deletePromptPreview(media: PromptVisualPreview): Promise<void> {
  await deletePromptPreviewFiles([media]);
}

export async function deletePromptPreviewFiles(previews: PromptVisualPreview[] = []): Promise<void> {
  if (!Array.isArray(previews)) return;
  await Promise.all(previews.flatMap((media) => [
    deletePreviewFile(media, media.storagePath, media.storageBucket),
    ...(media.thumbnailStoragePath ? [deletePreviewFile(media, media.thumbnailStoragePath, media.thumbnailStorageBucket || media.storageBucket)] : []),
  ]));
}
