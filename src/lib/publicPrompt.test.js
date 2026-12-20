import { expect, test } from 'vitest';
import { publicPrompt } from './publicPrompt.js';

const row = {authorName:'Anonymous', isPublic:true, title:'Title', content:'Body',
  authorId:'private-id', creatorId:'private-id', email:'hidden@example.org', projectId:'private-project',
  favoriteUsers:['private-id'], publicX:'hidden_x', tags:['ok',{email:'hidden'}], images:[{name:'hidden'}],
  visualPreviews:[{storageBucket:'prompt-previews-public',storagePath:'private-id/post/abc.jpg',fileName:'hidden.jpg'}]};
test('legacy and explicit anonymous posts have no identity, project or media fields',()=>{
  for (const data of [row,{...row,authorName:'Hidden',isAnonymous:true}]) {
    const out = publicPrompt(data);
    expect(out.authorName).toBe('Anonymous');
    expect(out.content).toBe('Body');
    expect(JSON.stringify(out)).not.toMatch(/private|hidden|authorId|creatorId|email|xUsername|visualPreviews|images/i);
  }
});
test('private and draft posts have no public payload',()=>{
  expect(publicPrompt({...row,isPublic:false})).toBeNull();
  expect(publicPrompt({...row,isDraft:true})).toBeNull();
});
test('named posts never include private previews',()=>{
  const post=publicPrompt({...row,authorName:'Named',visualPreviews:[{storageBucket:'prompt-previews-private'}]});
  expect(post.visualPreviews).toEqual([]);
  expect(post.authorId).toBeUndefined();
});
