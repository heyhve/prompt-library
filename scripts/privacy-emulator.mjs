// Run only against an isolated Firestore emulator loaded with firestore.rules.
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {initializeApp} from 'firebase/app';
import {getFirestore,connectFirestoreEmulator,doc,getDoc,setDoc,deleteDoc,updateDoc,
  query,where,getDocs,collection,writeBatch,terminate} from 'firebase/firestore';
const projectId = 'demo-prompt-privacy';
process.env.GCLOUD_PROJECT = projectId;
process.env.FIRESTORE_EMULATOR_HOST = '127.0.0.1:8787';
const client = uid => {
  const db = getFirestore(initializeApp({projectId},uid || 'guest'));
  connectFirestoreEmulator(db,'127.0.0.1',8787,uid ? {mockUserToken:{sub:uid}} : {});
  return db;
};
const owner=client('private-owner'), guest=client(), other=client('other');
const denied = promise => assert.rejects(promise,e=>e.code==='permission-denied');
const fixture = process.argv[2] ? readFileSync(process.argv[2],'utf8').split('\n')
  .filter(line=>line.startsWith('| PL-')).map(line=>line.split('|').slice(3,5).map(x=>x.trim()))
  : Array.from({length:100},(_,i)=>['Prompt '+i,'Content '+i]);
assert.equal(fixture.length,100);
const ref=(db,id)=>doc(db,'prompts',String(id));
import {createPrompt,updatePrompt,removePrompt} from '../src/lib/promptWrites.js';
import {increment,setLogLevel} from 'firebase/firestore';
setLogLevel('silent');
const view=(db,id)=>doc(db,'communityPrompts',String(id));
const base={authorId:'private-owner',creatorId:'private-owner',authorName:'Anonymous',isPublic:true,
  title:'Example',content:'Prompt',description:'Desc',category:'Writing',theme:'Writing',
  tags:[],modelType:[],createdAt:new Date(),updatedAt:new Date(),projectId:'private-project'};
const safe=row=>{
  assert.equal(row.authorName,'Anonymous');
  assert.doesNotMatch(JSON.stringify(row),/private-owner|real-user|hidden@example|secret_handle|authorId|creatorId|xProfileUrl|userId|projectId|visualPreviews|images/i);
};
try {
  await setDoc(doc(owner,'users','private-owner'),{role:'viewer',email:'hidden@example.org'});
  await setDoc(doc(owner,'publicAuthorProfiles','private-owner'),{displayName:'real-user',identityType:'x',xUsername:'secret_handle'});
  for(let i=0;i<100;i++){
    const [title,content]=fixture[i];
    await createPrompt(ref(owner,i),{...base,title,content});
  }
  await createPrompt(ref(owner,'new'),{...base,isAnonymous:true,authorName:'real-user',visualPreviews:[{fileName:'private-owner'}]});
  await createPrompt(ref(owner,'draft'),{...base,isPublic:false,isDraft:true});
  await createPrompt(ref(owner,'private'),{...base,isPublic:false});
  for(const db of [guest,other]){
    for(const path of ['users','publicAuthorProfiles']) await denied(getDoc(doc(db,path,'private-owner')));
    await denied(getDocs(query(collection(db,'prompts'),where('isPublic','==',true))));
    await denied(getDoc(ref(db,'new')));
  }
  await denied(setDoc(doc(other,'users','other'),{role:'admin'}));
  await denied(updateDoc(ref(other,0),{title:'unauthorized'}));
  await denied(deleteDoc(ref(other,0)));
  await denied(updateDoc(view(owner,0),{authorId:'private-owner'}));
  await denied(updateDoc(view(owner,0),{visualPreviews:[{storagePath:'private-owner'}]}));
  await denied(updateDoc(ref(owner,0),{isPublic:false}));
  await denied(deleteDoc(ref(owner,0)));
  const list=await getDocs(collection(guest,'communityPrompts'));
  assert.equal(list.size,101);
  list.docs.forEach(d=>safe(d.data()));
  for(let i=0;i<100;i++){
    await denied(getDoc(ref(guest,i)));
    const data=(await getDoc(view(guest,i))).data();
    assert.deepEqual([data.title,data.content],fixture[i]);
    safe(data);
  }
  assert.equal((await getDocs(query(collection(owner,'prompts'),where('authorId','==','private-owner')))).size,103);
  await updatePrompt(ref(owner,'new'),{title:'Revised'});
  assert.equal((await getDoc(view(guest,'new'))).data().title,'Revised');
  await updatePrompt(ref(owner,'new'),{isPublic:false});
  assert.equal((await getDoc(view(guest,'new'))).exists(),false);
  await updatePrompt(ref(owner,'new'),{isPublic:true,isAnonymous:false,authorName:'Named'});
  assert.equal((await getDoc(view(guest,'new'))).data().authorName,'Named');
  await updatePrompt(ref(owner,'new'),{isAnonymous:true,authorName:'Anonymous'});
  safe((await getDoc(view(guest,'new'))).data());
  const voteRef = doc(other,'votes','other','prompts','new');
  const unpaired=writeBatch(other);
  for(const target of [ref(other,'new'),view(other,'new')])unpaired.update(target,{score:increment(1),voteCount:increment(1),updatedAt:new Date()});
  await denied(unpaired.commit());
  const batch=writeBatch(other);
  batch.set(voteRef, {vote:'up',timestamp:new Date()});
  for(const target of [ref(other,'new'),view(other,'new')])batch.update(target,{score:increment(1),voteCount:increment(1),updatedAt:new Date(1000)});
  await batch.commit();
  assert.equal((await getDoc(voteRef)).data().vote,'up');
  await denied(getDoc(doc(owner,'votes','other','prompts','new')));
  await denied(deleteDoc(voteRef));
  for (const [vote,score,count] of [['down',-1,1],[null,0,0]]) {
    const change=writeBatch(other);
    if(vote) change.set(voteRef,{vote,timestamp:new Date()});
    else change.delete(voteRef);
    for(const target of [ref(other,'new'),view(other,'new')])change.update(target,{score,voteCount:count,updatedAt:new Date()});
    await change.commit();
  }
  await removePrompt(ref(owner,'new'));
  assert.equal((await getDoc(view(guest,'new'))).exists(),false);
  console.log('PASS 100 source records, owner library, future creation, privacy changes, edit, deletion, media exclusion and access rules');
}finally{await Promise.all([owner,guest,other].map(db=>terminate(db)))}
