import { useQuery } from '@tanstack/react-query';
import { doc, getDoc } from 'firebase/firestore';
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar';
import { db } from '@/lib/firebase';
import { getSafePromptAuthorName } from '@/lib/authorIdentity';
import type { PublicAuthorProfile } from '@/types';

interface PromptAuthorProps {
  authorId?: string;
  xUsername?: string;
  fallbackName?: string | null;
  fallbackAvatar?: string | null;
}

export function PromptAuthor({ authorId, fallbackName, fallbackAvatar, xUsername }: PromptAuthorProps) {
  const isAnonymous = fallbackName === 'Anonymous';
  const { data: stored } = useQuery({
    queryKey: ['public-author', authorId],
    enabled: !!db && !!authorId && !isAnonymous,
    queryFn: async () => {
      const snap = await getDoc(doc(db!, 'publicAuthorProfiles', authorId!));
      return snap.exists() ? snap.data() as PublicAuthorProfile : null;
    },
    staleTime: 60_000,
  });
  const author = isAnonymous ? undefined : stored ?? (xUsername ? {
    identityType: 'x', xUsername, xProfileUrl: 'https://x.com/' + encodeURIComponent(xUsername),
    displayName: fallbackName, photoURL: null,
  } : undefined);
  const name = isAnonymous ? 'Anonymous' : getSafePromptAuthorName(author?.displayName || fallbackName);
  const avatar = isAnonymous ? undefined : author?.photoURL || fallbackAvatar || undefined;
  const initials = name.slice(0, 1).toUpperCase() || 'P';
  const content = <span className="inline-flex min-w-0 items-center gap-2 align-middle">
    <Avatar className="h-6 w-6 shrink-0 border border-paper-200">
      <AvatarImage src={avatar} alt="" />
      <AvatarFallback className="bg-paper-100 text-xs text-paper-600">{initials}</AvatarFallback>
    </Avatar>
    <span className="min-w-0 truncate">{name}</span>
    {author?.identityType === 'x' && author.xUsername && <span className="shrink-0 text-paper-500">@{author.xUsername}</span>}
  </span>;

  return author?.identityType === 'x' && author.xUsername && author.xProfileUrl ? (
    <a href={author.xProfileUrl} target="_blank" rel="noreferrer" aria-label={`${name} (@${author.xUsername}) on X`} className="inline-flex max-w-full items-center gap-1 text-inherit transition hover:text-indigo-600">
      {content}
    </a>
  ) : content;
}
