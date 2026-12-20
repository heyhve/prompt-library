// Signed-out, read-only acceptance test. Never load an admin credential here.
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {initializeApp} from 'firebase/app';
import {snapshotEqual, getFirestore, doc, getDocFromServer, getDocsFromServer, collection, terminate} from 'firebase/firestore';
const rows=readFileSync(process.argv[2],'utf8').split('\n').filter(l=>l.startsWith('| PL-'))
  .map(l=>l.split('|').slice(1,5).map(x=>x.trim()));
assert.equal(rows.length,100);
const categories={'Writing':'Writing & Language','Research':'Research & Education','Product':'Product & Strategy',
'Productivity':'Business & Operations','Developer tools':'Development & Code','Communication':'Communication & Support'};
const allowed=new Set('isPublic isAnonymous authorName title description content theme category tags modelType createdAt updatedAt score voteCount favorites upvotes'.split(' '));
// Supply private names or handles locally, never in the repository or logs.
const privateTerms=(process.env.PROMPT_PRIVATE_TERMS ?? '').toLowerCase().split(',').map(s=>s.trim()).filter(Boolean);
function check(row) {
  assert.ok(row.isPublic && row.isAnonymous && row.authorName==='Anonymous');
  assert.ok(Object.keys(row).every(k=>allowed.has(k)));
  const serialized=JSON.stringify(row).toLowerCase();
  assert.ok(!/@|x\.com\/|twitter\.com\//.test(serialized));
  assert.ok(!privateTerms.some(term=>serialized.includes(term)), 'Private identity found in public record');
  assert.ok([row.tags,row.modelType].every(arr=>arr.every(v=>typeof v==='string')));
}
const db=getFirestore(initializeApp({projectId:'prompt-library-60332'}));
const denied=promise=>assert.rejects(promise,e=>e.code==='permission-denied');
try {
  const feed=await getDocsFromServer(collection(db,'communityPrompts'));
  const ids=new Set();
  await denied(getDocsFromServer(collection(db,'prompts')));
  await denied(getDocsFromServer(collection(db,'publicAuthorProfiles')));
  for (const [sourceId,category,title,content] of rows){
    const hits=feed.docs.filter(d=>d.data().title===title&&d.data().content===content);
    assert.equal(hits.length,1,sourceId);
    const d=hits[0], row=d.data();
    check(row);
    assert.equal(row.category,categories[category]);
    ids.add(d.id);
    const item=await getDocFromServer(d.ref);
    check(item.data());
    assert.ok(snapshotEqual(item,d));
    await denied(getDocFromServer(doc(db,'prompts',d.id)));
  }
  assert.equal(ids.size,100);
  console.log('Verified 100 feed records, 100 detail responses, 100 signed-out source denials, exact text and categories.');
  console.log('Anonymous records with no media in this feed:',feed.docs.filter(d=>d.data().isAnonymous&&!d.data().visualPreviews).length);
} finally { await terminate(db); }
