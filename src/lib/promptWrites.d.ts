import type { DocumentData, DocumentReference } from 'firebase/firestore';
export function createPrompt(ref: DocumentReference, data: DocumentData): Promise<void>;
export function updatePrompt(ref: DocumentReference, changes: DocumentData): Promise<void>;
export function removePrompt(ref: DocumentReference): Promise<void>;
