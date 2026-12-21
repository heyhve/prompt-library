import { Link, useLocation, useNavigate } from "react-router-dom";
import { lazy, Suspense, useEffect, useState } from "react";
import { Compass, Library, LogOut, Search, UserCircle, Mail, Plus } from "lucide-react";
import { useAuth } from "@/contexts/AuthContext";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";

const SearchModal = lazy(() => import("./SearchModal").then(m => ({ default: m.SearchModal })));

export default function Navigation() {
  const { user, logout } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const [searchOpen, setSearchOpen] = useState(false);
  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === "k") { event.preventDefault(); setSearchOpen(true); }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);
  const nav = [{ href: "/", label: "Community", icon: Compass }, { href: "/library", label: "My Library", icon: Library }];
  const userMenu = user ? <details className="relative"><summary className="flex cursor-pointer list-none items-center rounded-full focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"><Avatar className="h-8 w-8 border border-border"><AvatarImage src={user.photoURL || undefined} alt={user.displayName || ""}/><AvatarFallback className="bg-indigo-100 text-indigo-800">{user.displayName?.[0]?.toUpperCase() || "U"}</AvatarFallback></Avatar></summary><div className="absolute right-0 z-50 mt-2 w-52 rounded-md border bg-popover p-2 shadow-sm"><p className="truncate px-2 py-1 text-sm font-medium">{user.displayName || 'Prompt Lab member'}</p><button className="w-full rounded px-2 py-2 text-left text-sm hover:bg-secondary" onClick={() => navigate("/profile")}><UserCircle className="mr-2 inline h-4 w-4"/>Profile & settings</button><button className="w-full rounded px-2 py-2 text-left text-sm hover:bg-secondary" onClick={() => void logout()}><LogOut className="mr-2 inline h-4 w-4"/>Log out</button></div></details> : <button aria-label="Sign in" title="Sign in" onClick={() => navigate('/login')} className="flex h-8 w-8 items-center justify-center rounded-full bg-indigo-100 text-indigo-800 transition hover:bg-indigo-200"><UserCircle className="h-4 w-4"/></button>;
  return <>
    <aside className="fixed inset-y-0 left-0 z-40 hidden w-[200px] flex-col border-r border-paper-200 bg-paper-50 px-[15px] py-5 sm:flex">
      <Link to="/" aria-label="Prompt Lab home" className="flex items-center gap-2.5 px-2"><img src="/logo-nav.svg" alt="Prompt Lab" className="h-[35px] w-[35px] rounded-lg"/></Link>
      <div className="mt-10 px-2 text-xs font-medium uppercase tracking-[.16em] text-paper-400">Discover</div>
      <nav aria-label="Discover" className="mt-2">{nav.slice(0, 1).map(({ href, label, icon: Icon }) => <Link key={href} to={href} aria-current={location.pathname === href ? "page" : undefined} className={`flex h-9 items-center gap-2.5 rounded-md px-3 text-sm transition-colors ${location.pathname === href ? "bg-indigo-100 font-medium text-indigo-600" : "text-paper-600 hover:bg-paper-100"}`}><Icon className="h-[15px] w-[15px]" strokeWidth={1.7}/>{label}</Link>)}</nav>
      <div className="mt-6 px-2 text-xs font-medium uppercase tracking-[.16em] text-paper-400">Workspace</div>
      <nav aria-label="Workspace" className="mt-2">{nav.slice(1).map(({ href, label, icon: Icon }) => <Link key={href} to={href} aria-current={location.pathname === href ? "page" : undefined} className={`flex h-9 items-center gap-2.5 rounded-md px-3 text-sm transition-colors ${location.pathname === href ? "bg-indigo-100 font-medium text-indigo-600" : "text-paper-600 hover:bg-paper-100"}`}><Icon className="h-[15px] w-[15px]" strokeWidth={1.7}/>{label}</Link>)}</nav>
      <div className="mt-auto border-t border-paper-200 pt-3"><div className="flex items-center justify-between text-xs text-paper-400"><span>Prompt Lab · 2025</span><div className="flex items-center gap-3"><a href="mailto:promptlabapp@gmail.com" aria-label="Email Prompt Lab" className="hover:text-indigo-600"><Mail className="h-3.5 w-3.5"/></a><a href="https://x.com/PromptLab00" aria-label="𝕏 — Prompt Lab on X" className="text-sm hover:text-indigo-600">𝕏</a></div></div></div>
    </aside>
    <header className="sticky top-0 z-30 border-b border-paper-200 bg-paper-50 sm:ml-[200px]">
      <div className="mx-auto flex h-[62px] max-w-[1080px] items-center gap-4 px-4 sm:px-6 lg:px-[25px]">
        <button onClick={() => setSearchOpen(true)} className="flex h-9 min-w-0 flex-1 items-center gap-2 rounded-md border border-paper-200 bg-paper-surface px-3 text-left text-xs text-paper-400 shadow-[0_1px_2px_rgba(37,36,32,.03)] transition hover:border-paper-300 sm:mx-auto sm:max-w-[510px]">
          <Search className="h-3.5 w-3.5 shrink-0" strokeWidth={1.7}/><span className="truncate">Search projects, your prompts, and community...</span><span className="ml-auto border-l border-paper-200 pl-2 text-xs uppercase tracking-wide">All</span><kbd className="hidden rounded border border-paper-100 px-1 text-xs sm:inline">⌘K</kbd>
        </button><button onClick={() => navigate("/create")} className="flex h-9 shrink-0 items-center gap-1.5 rounded-md bg-indigo-600 px-2.5 text-xs font-medium text-white transition hover:bg-indigo-700 sm:px-3 sm:text-xs"><Plus className="h-3.5 w-3.5"/><span className="hidden sm:inline">Save Prompt</span><span className="sm:hidden">Save</span></button><div>{userMenu}</div>
      </div>
      <nav aria-label="Mobile navigation" className="flex gap-1 border-t border-paper-200 px-3 py-1 sm:hidden">{nav.map(({ href, label, icon: Icon }) => <Link key={href} to={href} className={`flex flex-1 items-center justify-center gap-1.5 rounded px-2 py-1.5 text-xs ${location.pathname === href ? "bg-indigo-100 text-indigo-600" : "text-paper-600"}`}><Icon className="h-3.5 w-3.5"/>{label}</Link>)}</nav>
    </header>
    {searchOpen && <Suspense fallback={null}><SearchModal onClose={() => setSearchOpen(false)}/></Suspense>}
  </>;
}
