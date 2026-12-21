import { communityPrompts } from '@/lib/community';
import { useEffect, useMemo, useRef, useState } from "react";

import { useNavigate } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import { ArrowDownUp, ArrowUpRight, Command, MessageCircle, PencilLine, Search, Sparkles, Telescope } from "lucide-react";
import { db } from "@/lib/firebase";
import { PromptAuthor } from "@/components/PromptAuthor";
import { PromptPreviewThumbnail } from "@/components/PromptPreviewThumbnail";

type Sort = "upvotes" | "recent" | "trending" | "saved";
const timestamp = (value: unknown) => { if (!value) return 0; const d = value as { toMillis?: () => number; seconds?: number }; return typeof d.toMillis === "function" ? d.toMillis() : d.seconds ? d.seconds * 1000 : new Date(value as string).getTime() || 0; };
const ago = (value: number) => {
  if (!value) return "—";
  const hours = Math.max(0, Math.floor((Date.now() - value) / 3600000));
  if (hours < 1) return "just now";
  if (hours < 24) return `${hours}h`;
  const days = Math.floor(hours / 24);
  return days < 30 ? `${days}d` : `${Math.floor(days / 30)}mo`;
};

const featuredThemes = [
  { catalog: "Writing & Language", title: "Writing", description: "Copy, storytelling & editing", icon: PencilLine },
  { catalog: "Research & Education", title: "Research", description: "Evidence, synthesis & learning", icon: Telescope },
  { catalog: "Product & Strategy", title: "Product", description: "Product thinking & strategy", icon: Sparkles },
  { catalog: "Business & Operations", title: "Productivity", description: "Planning, focus & workflows", icon: ArrowUpRight },
  { catalog: "Development & Code", title: "Developer tools", description: "Code, docs & technical work", icon: Command },
  { catalog: "Communication & Support", title: "Communication", description: "Support, teams & collaboration", icon: MessageCircle },
];

export function Community() {
  const navigate = useNavigate();
  const [theme, setTheme] = useState("");
  const [tag, setTag] = useState("");
  const [sort, setSort] = useState<Sort>("upvotes");
  const [search, setSearch] = useState("");
  const { data: prompts = [], isLoading, isError } = useQuery({ queryKey: ["community-prompts"], enabled: !!db, queryFn: communityPrompts });
  const searchTerms = useMemo(() => search.toLocaleLowerCase().trim().split(/\s+/).filter(Boolean), [search]);
  const filtered = useMemo(() => prompts.filter((p) => {
    if (theme && (p.theme || p.category) !== theme) return false;
    if (tag && !(p.tags ?? []).includes(tag)) return false;
    if (!searchTerms.length) return true;
    const searchable = [p.title, p.description, p.content, p.theme, p.category, p.authorName, ...(p.tags ?? []), ...(p.modelType ?? [])].map((value) => String(value ?? '')).join(' ').toLocaleLowerCase();
    return searchTerms.every((term) => searchable.includes(term));
  }).sort((a, b) => sort === "recent" ? timestamp(b.createdAt) - timestamp(a.createdAt) : sort === "saved" ? (b.favorites ?? 0) - (a.favorites ?? 0) : sort === "trending" ? ((b.upvotes ?? 0) / (1 + (Date.now() - timestamp(b.createdAt)) / 86400000)) - ((a.upvotes ?? 0) / (1 + (Date.now() - timestamp(a.createdAt)) / 86400000)) : (b.upvotes ?? b.score ?? 0) - (a.upvotes ?? a.score ?? 0)), [prompts, theme, tag, sort, searchTerms]);
  const cards = useMemo(() => featuredThemes.map((item) => {
    const records = prompts.filter((prompt) => (prompt.theme || prompt.category) === item.catalog);
    return { ...item, count: records.length, updated: Math.max(0, ...records.map((prompt) => timestamp(prompt.updatedAt))) };
  }), [prompts]);
  const tags = useMemo(() => [...new Set(prompts.filter((p) => !theme || (p.theme || p.category) === theme).flatMap((p) => p.tags))].sort(), [prompts, theme]);
  const [limit, setLimit] = useState(12);
  const more = useRef<HTMLButtonElement>(null);
  const hasMore = limit < filtered.length;
  useEffect(() => {
    const button = more.current;
    if (!button || !('IntersectionObserver' in window)) return;
    const observer = new IntersectionObserver(([entry]) => {
      if (entry.isIntersecting) setLimit(current => current + 12);
    }, { rootMargin: '600px' });
    observer.observe(button);
    return () => observer.disconnect();
  }, [hasMore, limit]);

  return <div className="mx-auto max-w-[1080px] px-5 pb-16 pt-9 sm:px-7 lg:px-[25px] lg:pt-10">
    <section className="border-b border-paper-200 pb-7 sm:pb-8">
      <p className="font-mono text-xs font-medium uppercase tracking-[.2em] text-paper-400">The Prompt Lab Community</p>
      <h1 className="mt-2 font-display text-[clamp(1.65rem,5.8vw,3.25rem)] leading-[.98] tracking-[-.035em] text-paper-900"><span className="whitespace-nowrap">Find, Save and Organize</span><br/><span className="whitespace-nowrap">your next <em className="text-indigo-600">great prompt.</em></span></h1>
      <p className="mt-4 max-w-[445px] text-sm leading-[1.55] text-paper-600">Browse prompts shared by the community, save and organize yours.</p>
    </section>

    <section className="mt-6 sm:mt-7">
      <div className="mb-3 flex flex-wrap items-baseline gap-x-3 gap-y-1"><h2 className="font-display text-2xl leading-none text-paper-900">Explore by theme</h2><p className="text-xs text-paper-400">Curated paths into the community</p></div>
      <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
        {cards.map(({ catalog, title, description, icon: Icon, count, updated }) => <button key={catalog} aria-pressed={theme === catalog} onClick={() => { setTheme(theme === catalog ? "" : catalog); setTag(""); }} className={`group flex min-h-[68px] items-center gap-3 rounded-md border px-3 py-2.5 text-left transition ${theme === catalog ? "border-indigo-300 bg-indigo-100" : "border-paper-200 bg-paper-50 hover:border-paper-300 hover:bg-paper-surface"}`}>
          <span className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-full border ${theme === catalog ? "border-indigo-300 bg-indigo-50 text-indigo-700" : "border-paper-200 bg-paper-surface text-indigo-600"}`}><Icon className="h-3.5 w-3.5" strokeWidth={1.35}/></span>
          <span className="min-w-0 flex-1"><span className={`block font-display text-base leading-5 ${theme === catalog ? "text-indigo-900" : "text-paper-900"}`}>{title}</span><span className={`mt-0.5 block truncate text-xs ${theme === catalog ? "text-indigo-800" : "text-paper-400"}`}>{description}</span><span className={`mt-0.5 block text-xs ${theme === catalog ? "text-indigo-800" : "text-paper-400"}`}>{count} prompts · Updated {ago(updated)}</span></span>
          <ArrowUpRight className="h-3.5 w-3.5 shrink-0 text-paper-400 transition group-hover:-translate-y-0.5 group-hover:translate-x-0.5 group-hover:text-indigo-600" strokeWidth={1.4}/>
        </button>)}
      </div>
    </section>

    <section className="mt-7 sm:mt-8">
      <div className="flex flex-wrap items-baseline gap-x-3 gap-y-1"><h2 className="font-display text-2xl leading-none text-paper-900">Community prompts</h2><p className="text-xs text-paper-400">Showing {filtered.length} prompts</p>{(theme || tag || search) && <button className="text-xs text-indigo-600 hover:text-indigo-800" onClick={() => { setTheme(""); setTag(""); setSearch(""); }}>Clear filters</button>}</div>
      <div className="mt-3 flex flex-wrap gap-1.5">
        {tags.map((item) => <button key={item} onClick={() => setTag(tag === item ? "" : item)} aria-pressed={tag === item} className={`rounded-full border px-2.5 py-[5px] font-mono text-xs transition ${tag === item ? "border-indigo-300 bg-indigo-50 text-indigo-700" : "border-paper-200 bg-paper-100 text-paper-600 hover:border-paper-300"}`}>#{item.toLowerCase()}</button>)}
      </div>
      <div className="mt-3 flex flex-wrap items-center justify-between gap-2">
        <label className="flex h-8 min-w-[190px] items-center gap-2 rounded-md border border-paper-200 bg-paper-50 px-2.5 text-paper-400"><Search className="h-3.5 w-3.5"/><input aria-label="Search these prompts" value={search} onChange={(event) => setSearch(event.target.value)} placeholder="Search these prompts" className="w-full bg-transparent text-xs text-paper-800 outline-none placeholder:text-paper-400"/></label>
        <label className="flex items-center gap-2 text-xs text-paper-400">Sort by <span className="relative"><ArrowDownUp className="pointer-events-none absolute left-2 top-1/2 h-3 w-3 -translate-y-1/2 text-paper-600"/><select aria-label="Sort prompts" value={sort} onChange={(e) => setSort(e.target.value as Sort)} className="h-8 appearance-none rounded-md border border-paper-200 bg-paper-50 pl-7 pr-3 text-xs text-paper-800"><option value="upvotes">Most upvoted</option><option value="recent">Recently added</option><option value="trending">Trending</option><option value="saved">Most saved</option></select></span></label>
      </div>
      {isLoading ? <div className="py-16 text-center text-xs text-paper-500">Loading community prompts…</div> : isError ? <div role="alert" className="py-16 text-center text-xs text-destructive">Community prompts could not be loaded. Please try again.</div> : filtered.length ? <div className="mt-2 divide-y divide-paper-200 border-y border-paper-200">{filtered.slice(0, limit).map((prompt) => <div key={prompt.id} className="flex flex-col gap-3 py-4 transition hover:bg-paper-50 sm:flex-row sm:items-center sm:justify-between sm:px-2"><PromptPreviewThumbnail previews={prompt.visualPreviews} className="aspect-video w-full shrink-0 sm:w-32"/><button onClick={() => navigate(`/prompt/${prompt.id}`)} className="min-w-0 flex-1 text-left"><span className="block font-display text-lg leading-6 text-paper-900">{prompt.title}</span><span className="mt-1 line-clamp-1 block text-xs leading-4 text-paper-600">{prompt.description}</span><span className="mt-2 flex flex-wrap gap-1">{(prompt.theme || prompt.category) && <span className="rounded-full bg-indigo-100 px-2 py-0.5 text-xs text-indigo-700">{prompt.theme || prompt.category}</span>}{prompt.tags.map((item) => <span key={item} className="rounded-full bg-paper-100 px-2 py-0.5 font-mono text-xs text-paper-600">#{item}</span>)}</span></button><span className="flex shrink-0 items-center justify-between gap-3 text-xs text-paper-500 sm:flex-col sm:items-end"><span className="max-w-full"><PromptAuthor xUsername={prompt.xUsername} authorId={prompt.authorId} fallbackName={prompt.authorName || "Community member"}/><span> · {prompt.modelType?.join(", ") || "Any model"}</span></span><span className="text-paper-700">↑ {prompt.upvotes ?? prompt.score ?? 0} · ♡ {prompt.favorites ?? 0}</span></span></div>)}
        {hasMore && <button ref={more} className="w-full py-4 text-sm text-indigo-700" onClick={() => setLimit(current => current + 12)}>Show more prompts</button>}
      </div> : <div className="mt-4 rounded-md border border-dashed border-paper-200 p-10 text-center"><h3 className="font-display text-xl text-paper-900">No prompts found</h3><p className="mt-2 text-xs text-paper-500">Try another theme, tag, or search.</p><button className="mt-4 text-xs text-indigo-600" onClick={() => { setTheme(""); setTag(""); setSearch(""); }}>Clear filters</button></div>}
    </section>
  </div>;
}
