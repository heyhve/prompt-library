import { useMemo, useState } from "react";
import { useNavigate, useSearchParams } from "react-router-dom";
import { addDoc, collection, getDocs, orderBy, query, where } from "firebase/firestore";
import { ArrowUpRight, Folder, FolderPlus, Globe2, LockKeyhole, Plus, Search, X } from "lucide-react";
import { db } from "@/lib/firebase";
import { useAuth } from "@/contexts/AuthContext";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Prompt } from "@/types";
import { PromptPreviewThumbnail } from "@/components/PromptPreviewThumbnail";

const date = (value: unknown) => { if (!value) return "—"; const d = value instanceof Date ? value : typeof (value as { toDate?: () => Date }).toDate === "function" ? (value as { toDate: () => Date }).toDate() : new Date(value as string); return Number.isNaN(d.getTime()) ? "—" : new Intl.DateTimeFormat(undefined, { month: "short", day: "numeric", year: "numeric" }).format(d); };

export function MyRecipes() {
  const { user, signInWithGoogle } = useAuth();
  const navigate = useNavigate();
  const client = useQueryClient();
  const [search, setSearch] = useState("");
  const [newProject, setNewProject] = useState("");
  const [showProjects, setShowProjects] = useState(false);
  const [showProjectForm, setShowProjectForm] = useState(false);
  const [params, setParams] = useSearchParams();
  const selectedProject = params.get("project") || "";
  const { data: projects = [] } = useQuery({ queryKey: ["projects", user?.uid], enabled: !!user && !!db, queryFn: async () => { const snap = await getDocs(query(collection(db!, "users", user!.uid, "projects"), orderBy("updatedAt", "desc"))); return snap.docs.map((d) => ({ id: d.id, ...d.data() } as { id: string; name: string; updatedAt?: unknown })); } });
  const { data: prompts = [] } = useQuery({ queryKey: ["my-prompts", user?.uid], enabled: !!user && !!db, queryFn: async () => { const snap = await getDocs(query(collection(db!, "prompts"), where("authorId", "==", user!.uid))); return snap.docs.filter((d) => d.data().isDraft !== true).map((d) => ({ id: d.id, ...d.data(), tags: Array.isArray(d.data().tags) ? d.data().tags : [] } as Prompt)); } });
  const filtered = useMemo(() => prompts.filter((p) => (!selectedProject || p.projectId === selectedProject) && `${p.title} ${p.description} ${p.theme ?? p.category ?? ""} ${(p.tags ?? []).join(" ")} ${(p.modelType ?? []).join(" ")}`.toLowerCase().includes(search.toLowerCase().trim())), [prompts, search, selectedProject]);
  const projectPrompts = filtered.filter((prompt) => prompt.projectId);
  const uncategorized = filtered.filter((prompt) => !prompt.projectId);
  const createProject = async () => {
    if (!user || !db || !newProject.trim()) return;
    const now = new Date();
    await addDoc(collection(db, "users", user.uid, "projects"), { name: newProject.trim(), createdAt: now, updatedAt: now });
    setNewProject(""); setShowProjectForm(false);
    client.invalidateQueries({ queryKey: ["projects", user.uid] });
  };
  const projectCards = projects.slice(0, showProjects ? undefined : 4);

  const promptRows = (items: Prompt[]) => <div className="divide-y divide-paper-200 border-y border-paper-200">{items.map((prompt) => <button key={prompt.id} onClick={() => navigate(`/prompt/${prompt.id}`)} className="flex w-full flex-col gap-3 py-4 text-left transition hover:bg-paper-50 sm:flex-row sm:items-center sm:justify-between sm:px-2"><PromptPreviewThumbnail previews={prompt.visualPreviews} className="aspect-video w-full shrink-0 sm:w-32"/><span className="min-w-0 flex-1"><span className="block truncate font-display text-lg leading-6 text-paper-900">{prompt.title}</span><span className="mt-1 block line-clamp-1 text-xs leading-4 text-paper-600">{prompt.description}</span><span className="mt-2 flex flex-wrap gap-1">{(prompt.theme || prompt.category) && <span className="rounded-full bg-indigo-100 px-2 py-0.5 text-xs text-indigo-700">{prompt.theme || prompt.category}</span>}{(prompt.tags ?? []).map((tag) => <span key={tag} className="rounded-full bg-paper-100 px-2 py-0.5 font-mono text-xs text-paper-600">#{tag}</span>)}</span></span><span className="flex shrink-0 flex-wrap gap-x-3 gap-y-1 text-xs text-paper-500"><span>{prompt.modelType?.join(", ") || "Any model"}</span><span className="inline-flex items-center gap-1">{prompt.isPublic ? <Globe2 className="h-3 w-3"/> : <LockKeyhole className="h-3 w-3"/>}{prompt.isPublic ? "Public" : "Private"}</span><span>Created {date(prompt.createdAt)}</span><span>Edited {date(prompt.updatedAt)}</span></span></button>)}</div>;

  if (!user) return <div className="min-h-screen bg-paper-50 px-5 py-16 text-paper-900"><div className="mx-auto max-w-[1080px]"><p className="font-mono text-xs uppercase tracking-[.2em] text-paper-400">My Workspace</p><h1 className="mt-2 font-display text-5xl">My Library</h1><p className="mt-3 text-sm text-paper-600">Sign in to organize your prompts and projects.</p><Button onClick={signInWithGoogle} className="mt-6 rounded-md bg-indigo-600 text-white hover:bg-indigo-700">Sign in with Google</Button></div></div>;

  return <div className="min-h-screen bg-paper-50 px-5 pb-16 pt-9 text-paper-900 sm:px-7 lg:px-[25px] lg:pt-10">
    <div className="mx-auto max-w-[1080px]">
      <header className="border-b border-paper-200 pb-7 sm:pb-8"><p className="font-mono text-xs font-medium uppercase tracking-[.2em] text-paper-400">My Workspace</p><h1 className="mt-2 font-display text-5xl leading-none tracking-[-.03em] sm:text-6xl">My Library</h1><p className="mt-3 max-w-[445px] text-sm leading-[1.55] text-paper-600">Your prompts, gathered around the projects you work on.</p></header>

      <section className="mt-6 sm:mt-7"><div className="mb-3 flex flex-wrap items-baseline justify-between gap-3"><div className="flex items-baseline gap-2.5"><h2 className="font-display text-2xl leading-none">Projects</h2><span className="font-mono text-xs text-paper-400">{projects.length}</span></div><div className="flex items-center gap-2"><button onClick={() => setShowProjects(!showProjects)} className="px-2 py-2 text-xs text-indigo-600 transition hover:text-indigo-800">{showProjects ? "Show less" : "View all projects"}</button><Button onClick={() => setShowProjectForm(!showProjectForm)} className="h-8 gap-1.5 rounded-md bg-indigo-600 px-3 text-xs text-white hover:bg-indigo-700"><FolderPlus className="h-3.5 w-3.5"/>New Project</Button></div></div>
        {showProjectForm && <form className="mb-3 flex flex-wrap gap-2 rounded-md border border-paper-200 bg-paper-surface p-3" onSubmit={(event) => { event.preventDefault(); void createProject(); }}><Input autoFocus aria-label="New project name" value={newProject} onChange={(event) => setNewProject(event.target.value)} placeholder="Name your project" className="h-8 max-w-xs rounded-md border-paper-200 bg-paper-50 text-xs"/><Button type="submit" disabled={!newProject.trim()} className="h-8 rounded-md bg-indigo-600 px-3 text-xs text-white hover:bg-indigo-700">Create project</Button><button type="button" aria-label="Cancel" onClick={() => setShowProjectForm(false)} className="flex h-8 w-8 items-center justify-center rounded-md text-paper-500 hover:bg-paper-100"><X className="h-4 w-4"/></button></form>}
        {projectCards.length ? <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">{projectCards.map((project) => { const count = prompts.filter((prompt) => prompt.projectId === project.id).length; const active = selectedProject === project.id; return <button key={project.id} aria-pressed={active} onClick={() => setParams(active ? {} : { project: project.id })} className={`group flex min-h-[68px] items-center gap-3 rounded-md border px-3 py-2.5 text-left transition ${active ? "border-indigo-600 bg-indigo-100 ring-2 ring-indigo-500" : "border-paper-200 bg-paper-50 hover:border-paper-300 hover:bg-paper-surface"}`}><span className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-full border ${active ? "border-indigo-300 bg-indigo-50 text-indigo-700" : "border-paper-200 bg-paper-surface text-indigo-600"}`}><Folder className="h-3.5 w-3.5" strokeWidth={1.4}/></span><span className="min-w-0 flex-1"><span className={`block truncate font-display text-base leading-5 ${active ? "text-indigo-900" : "text-paper-900"}`}>{project.name}</span><span className="mt-1 block text-xs text-paper-500">{count} prompts · Updated {date(project.updatedAt)}</span></span><ArrowUpRight className="h-3.5 w-3.5 text-paper-400 transition group-hover:text-indigo-600"/></button>; })}</div> : <div className="rounded-md border border-dashed border-paper-200 p-5 text-xs text-paper-500">Your projects will appear here. Create one to group related prompts.</div>}
      </section>

      <section className="mt-7 sm:mt-8"><div className="flex flex-wrap items-end justify-between gap-3 border-b border-paper-200 pb-3"><div><div className="flex items-baseline gap-2.5"><h2 className="font-display text-2xl leading-none">Your prompts</h2><span className="text-xs text-paper-400">Showing {filtered.length} prompts</span></div><p className="mt-1.5 text-xs text-paper-500">Search and manage prompts in your library.</p></div><div className="flex flex-wrap items-center gap-2"><label className="flex h-8 w-full items-center gap-2 rounded-md border border-paper-200 bg-paper-surface px-2.5 text-paper-400 sm:w-56"><Search className="h-3.5 w-3.5"/><input value={search} onChange={(event) => setSearch(event.target.value)} placeholder="Search your library" className="w-full bg-transparent text-xs text-paper-800 outline-none placeholder:text-paper-400"/></label><Button onClick={() => navigate("/create")} className="h-8 gap-1.5 rounded-md bg-indigo-600 px-3 text-xs text-white hover:bg-indigo-700"><Plus className="h-3.5 w-3.5"/>New Prompt</Button></div></div>
        {projectPrompts.length > 0 && <section className="mt-4"><h3 className="mb-2 font-display text-lg">In projects</h3>{promptRows(projectPrompts)}</section>}
        {uncategorized.length > 0 && <section className="mt-7"><div className="mb-2 flex items-baseline justify-between"><h3 className="font-display text-2xl">Uncategorized</h3><span className="font-mono text-xs text-paper-400">{uncategorized.length} prompts</span></div>{promptRows(uncategorized)}</section>}
        {!filtered.length && <div className="mt-4 rounded-md border border-dashed border-paper-200 px-6 py-12 text-center"><h3 className="font-display text-lg">{search ? "No prompts found" : "Your prompt library is ready"}</h3><p className="mt-2 text-xs text-paper-500">{search ? "Try a different search." : "Create a prompt to see it here."}</p></div>}
      </section>
    </div>
  </div>;
}
