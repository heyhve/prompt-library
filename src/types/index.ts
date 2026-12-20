export interface User {
  uid: string;
  email: string | null;
  displayName: string;
  photoURL: string;
  role: 'admin' | 'creator' | 'viewer';
  createdAt: string;
  lastLogin: string;
  providers?: string[];
  xProfile?: XProfile | null;
  show_x_as_author?: boolean;
}

export interface XProfile {
  id: string;
  username: string | null;
  displayName: string;
  photoURL: string | null;
  profileURL: string | null;
}

export interface PublicAuthorProfile {
  displayName: string;
  photoURL: string | null;
  identityType: 'promptlab' | 'x';
  xUsername?: string;
  xProfileUrl?: string;
}

export interface PromptVisualPreview {
  id: string;
  promptId: string;
  storageProvider?: 'firebase' | 'supabase';
  storageBucket?: string;
  storagePath: string;
  thumbnailStorageBucket?: string;
  thumbnailStoragePath?: string;
  mediaType: 'image' | 'video';
  fileName: string;
  fileSize: number;
  mimeType: string;
  order: number;
  isPrimary: boolean;
  createdAt: string;
}

export interface Prompt {
  id: string;
  title: string;
  content: string;
  description: string;
  category: string;
  theme?: string;
  projectId?: string;
  tags: string[];
  modelType: string[];
  authorId: string;
  authorName: string;
  xUsername?: string;
  isAnonymous?: boolean;
  createdAt: string;
  updatedAt: string;
  upvotes: number;
  score?: number;
  favorites?: number;
  isFeatured: boolean;
  isFlagged: boolean;
  flagReason?: string;
  userVote?: 'up' | 'down' | null;
  usageTips?: string;
  recommendedModels?: string[];
  images?: {
    url: string;
    name: string;
  }[];
  visualPreviews?: PromptVisualPreview[];
  creatorId: string;
  isPublic: boolean;
}

export interface UserFavorite {
  userId: string;
  promptId: string;
  createdAt: Date;
}

export interface UserVote {
  userId: string;
  promptId: string;
  vote: 1 | -1;
  createdAt: Date;
}
