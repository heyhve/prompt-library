// Run only against the isolated demo project, after privacy-emulator.mjs.
import assert from 'node:assert/strict';
import {initializeApp} from 'firebase/app';
import {connectStorageEmulator, getStorage, ref, uploadBytes, getMetadata, deleteObject} from 'firebase/storage';

const projectId = 'demo-prompt-privacy';
const bucket = uid => {
  const app = initializeApp({projectId, storageBucket: projectId+'.appspot.com'}, uid || 'guest');
  const storage = getStorage(app);
  connectStorageEmulator(storage, '127.0.0.1', 9199, uid ? {mockUserToken:{sub:uid}} : {});
  return storage;
};
const owner=bucket('private-owner'), guest=bucket(), other=bucket('other');
const denied = promise => assert.rejects(promise,e=>e.code==='storage/unauthorized');
const bytes = new Uint8Array([1,2,3]);
for (const path of ['prompts/private-owner/test.jpg','prompt-previews/private-owner/private/test.jpg']) {
  const target=ref(owner,path);
  const metadata={contentType:'image/jpeg',customMetadata:{ownerId:'private-owner',promptId:'private'}};
  await denied(uploadBytes(target,bytes,{...metadata,contentType:'text/html'}));
  await uploadBytes(target,bytes,metadata);
  assert.equal((await getMetadata(target)).size,bytes.length);
  for (const storage of [guest,other]) {
    await denied(getMetadata(ref(storage,path)));
    await denied(deleteObject(ref(storage,path)));
  }
  await deleteObject(target);
}
console.log('PASS Storage owner access, content types and private files');
