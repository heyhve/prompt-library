import { doc, runTransaction, writeBatch } from 'firebase/firestore';
import { publicPrompt } from './publicPrompt.js';

function publish(batch, ref, data) {
  const view = doc(ref.firestore, 'communityPrompts', ref.id);
  const projection = publicPrompt(data);
  if (projection) batch.set(view, projection);
  else batch.delete(view);
}

export async function createPrompt(ref, data) {
  const batch = writeBatch(ref.firestore);
  batch.set(ref, data);
  if (data.isPublic) publish(batch, ref, data);
  await batch.commit();
}

export async function updatePrompt(ref, changes) {
  await runTransaction(ref.firestore, async tx => {
    const current = await tx.get(ref);
    if (!current.exists()) throw new Error('Prompt no longer exists.');
    const before = current.data();
    const after = {...before, ...changes};
    tx.update(ref, changes);
    if (before.isPublic || after.isPublic) publish(tx, ref, after);
  });
}

export async function removePrompt(ref) {
  await runTransaction(ref.firestore, async tx => {
    const current = await tx.get(ref);
    if (!current.exists()) return;
    if (current.data().isPublic) tx.delete(doc(ref.firestore, 'communityPrompts', ref.id));
    tx.delete(ref);
  });
}
