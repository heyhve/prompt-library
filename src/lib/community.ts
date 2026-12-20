import { collection, doc, getDocs, getDocFromServer, type Firestore, type DocumentData } from 'firebase/firestore';
import type { Prompt } from '@/types';
import { db } from './firebase';

export async function communityPrompts(): Promise<Prompt[]> {
  if (!db) return [];
  const snapshot = await getDocs(collection(db, 'communityPrompts'));
  return snapshot.docs.map(d => {
    const data = d.data();
    return {...data, id: d.id, createdAt: data.createdAt?.toDate?.().toISOString() ?? data.createdAt,
      updatedAt: data.updatedAt?.toDate?.().toISOString() ?? data.updatedAt} as Prompt;
  });
}

export async function readPrompt(store: Firestore, id: string, signedIn: boolean): Promise<DocumentData | null> {
  if (signedIn) {
    try {
      const owned = await getDocFromServer(doc(store, 'prompts', id));
      return owned.data() ?? null;
    } catch (error) {
      if ((error as {code?: string}).code !== 'permission-denied') throw error;
    }
  }
  const visible = await getDocFromServer(doc(store, 'communityPrompts', id));
  return visible.data() ?? null;
}
