import { useEffect, useRef, useState } from 'react';
import { Image as ImageIcon, LoaderCircle, Play } from 'lucide-react';
import type { PromptVisualPreview } from '@/types';

interface PromptPreviewAssetProps {
  media: PromptVisualPreview;
  className?: string;
  eager?: boolean;
  controls?: boolean;
  thumbnail?: boolean;
}

export function PromptPreviewAsset({ media, className = '', eager = false, controls = false, thumbnail = false }: PromptPreviewAssetProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  const [isVisible, setIsVisible] = useState(eager);
  const [objectUrl, setObjectUrl] = useState('');
  const [hasError, setHasError] = useState(false);
  const thumbnailPath = thumbnail ? media.thumbnailStoragePath : undefined;
  const missingThumbnail = thumbnail && !thumbnailPath;
  const sourcePath = thumbnailPath || media.storagePath;

  useEffect(() => {
    if (eager) {
      setIsVisible(true);
      return;
    }
    const node = containerRef.current;
    if (!node) return;
    if (!('IntersectionObserver' in window)) {
      setIsVisible(true);
      return;
    }
    const observer = new IntersectionObserver(([entry]) => {
      if (entry.isIntersecting) {
        setIsVisible(true);
        observer.disconnect();
      }
    }, { rootMargin: '160px' });
    observer.observe(node);
    return () => observer.disconnect();
  }, [eager]);

  useEffect(() => {
    if (!isVisible || missingThumbnail) return;
    let cancelled = false;
    let loadedUrl = '';
    setObjectUrl('');
    setHasError(false);
    void import('@/lib/visualPreviews')
      .then(({ getPrivatePreviewObjectUrl }) => getPrivatePreviewObjectUrl(sourcePath, media, !!thumbnailPath))
      .then((url) => {
      loadedUrl = url;
      if (cancelled && url.startsWith('blob:')) URL.revokeObjectURL(url);
      else setObjectUrl(url);
    }).catch(() => {
      if (!cancelled) setHasError(true);
    });
    return () => {
      cancelled = true;
      if (loadedUrl.startsWith('blob:')) URL.revokeObjectURL(loadedUrl);
    };
  }, [isVisible, missingThumbnail, sourcePath]);

  return <div ref={containerRef} className={`relative overflow-hidden bg-paper-100 ${className}`}>
    {missingThumbnail ? <div className="flex h-full w-full items-center justify-center text-paper-300">{media.mediaType === 'video' ? <Play className="h-7 w-7 fill-current"/> : <ImageIcon className="h-6 w-6"/>}</div> : objectUrl && !hasError ? media.mediaType === 'video' && controls ? <video src={objectUrl} controls muted={false} preload="metadata" playsInline className="h-full w-full object-contain" aria-label={media.fileName} /> : <img src={objectUrl} alt={media.fileName} loading="lazy" className={`h-full w-full ${controls || eager ? 'object-contain' : 'object-cover'}`} /> : <div className="flex h-full w-full items-center justify-center text-paper-400" aria-label={hasError ? 'Preview unavailable' : 'Loading preview'}>{hasError ? <span className="px-2 text-center text-xs">Preview unavailable</span> : <LoaderCircle className="h-4 w-4 animate-spin" />}</div>}
    {media.mediaType === 'video' && !controls && !hasError && (!thumbnail || !!media.thumbnailStoragePath) && <span className="pointer-events-none absolute inset-0 flex items-center justify-center"><span className="flex h-8 w-8 items-center justify-center rounded-full bg-paper-900/65 text-white"><Play className="h-3.5 w-3.5 fill-current" /></span></span>}
  </div>;
}
