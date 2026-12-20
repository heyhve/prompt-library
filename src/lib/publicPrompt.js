// The same projection is used for new posts, edits and the one-time backfill.
// No owner, project, interaction history or arbitrary nested maps are copied.
const text = value => typeof value === 'string' ? value : '';
const strings = value => Array.isArray(value) ? value.filter(v => typeof v === 'string') : [];
export function publicPrompt(data) {
  if (data.isPublic !== true || data.isDraft) return null;
  const name = text(data.authorName).trim();
  const anonymous = data.isAnonymous === true || !name || /^anonymous$/i.test(name);
  const result = {
    isPublic: true, isAnonymous: anonymous,
    authorName: anonymous ? 'Anonymous' : (name.includes('@') ? 'Community member' : name),
    title: text(data.title), description: text(data.description), content: text(data.content),
    theme: text(data.theme), category: text(data.category),
    tags: strings(data.tags), modelType: strings(data.modelType),
    createdAt: data.createdAt, updatedAt: data.updatedAt,
  };
  for (const key of ['score','upvotes','voteCount','favorites']) {
    if (Number.isFinite(data[key])) result[key] = data[key];
  }
  if (!anonymous) {
    if (data.publicX && /^[a-zA-Z0-9_]{1,15}$/.test(data.publicX)) result.xUsername = data.publicX;
    result.visualPreviews = (data.visualPreviews || []).filter(m =>
      m.storageBucket === 'prompt-previews-public' &&
      (!m.thumbnailStorageBucket || m.thumbnailStorageBucket === 'prompt-previews-public'));
  }
  return result;
}
