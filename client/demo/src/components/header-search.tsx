// header-search.tsx — the student shell's sticky header search box.
// Lives in components/ (not features/) because RoleShell owns the band and
// components/ must never import from features/ (§6.4). It reuses the public
// GET /colleges endpoint via the shared collegesQueryOptions helper — no server
// change. Submitting warms the search-page cache (prefetch) in parallel with
// the route push, so /search?query= renders with its result already in flight.
//
// It is NOT rendered on /search (app-shell.tsx omits it there) — the search page
// owns its own hero search pill.
'use client';
import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { useQueryClient } from '@tanstack/react-query';
import { T } from '@/lib/tokens';
import { I } from '@/components/ui/icons';
import { collegesQueryOptions } from '@/hooks/use-colleges';

// Must mirror the search page's default (empty) filter shape so the prefetched
// query key matches the one /search will mount with.
function searchFilters(query: string) {
  return { query: query || undefined, sort: 'relevance', limit: 100 };
}

export function HeaderSearch() {
  const router = useRouter();
  const queryClient = useQueryClient();
  const [value, setValue] = useState('');

  const submit = () => {
    const q = value.trim();
    // Warm the search page's cache in parallel with the redirect (§3.5 spirit).
    queryClient.prefetchQuery(collegesQueryOptions(searchFilters(q)));
    router.push(q ? `/search?query=${encodeURIComponent(q)}` : '/search');
  };

  return (
    <div
      className="flex h-10 items-center gap-2 rounded-xl border bg-white px-3"
      style={{ borderColor: T.border }}
    >
      <I.Search size={16} color={T.muted} className="shrink-0" />
      <input
        type="search"
        value={value}
        onChange={(e) => setValue(e.target.value)}
        onKeyDown={(e) => e.key === 'Enter' && submit()}
        placeholder="Search colleges, courses or cities…"
        aria-label="Search colleges"
        className="flex-1 min-w-0 truncate bg-transparent text-sm outline-none"
        style={{ color: T.ink }}
      />
      <button
        type="button"
        onClick={submit}
        aria-label="Search"
        className="shrink-0 inline-flex h-7 w-7 items-center justify-center rounded-lg"
        style={{ color: T.action }}
      >
        <I.ArrowR size={15} />
      </button>
    </div>
  );
}
