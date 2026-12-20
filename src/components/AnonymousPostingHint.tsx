import { Info } from 'lucide-react';

export function AnonymousPostingHint() {
  return <span className="relative inline-flex group">
    <button type="button" aria-label="About anonymous posting" aria-describedby="anonymous-posting-hint" className="inline-flex h-6 w-6 items-center justify-center rounded-full text-paper-500 transition hover:bg-indigo-100 hover:text-indigo-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500">
      <Info className="h-3.5 w-3.5" />
    </button>
    <span id="anonymous-posting-hint" role="tooltip" className="pointer-events-none absolute bottom-full left-1/2 z-50 mb-2 w-64 -translate-x-1/2 rounded-md border border-paper-200 bg-paper-surface px-3 py-2 text-xs leading-5 text-paper-700 opacity-0 shadow-lg transition-opacity group-hover:opacity-100 group-focus-within:opacity-100">
      Hide your identity and keep media previews private.
    </span>
  </span>;
}
