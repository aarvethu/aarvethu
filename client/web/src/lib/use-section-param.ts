// use-section-param.ts — deep-linkable section/edit state for the unified
// college profile editor (§6.1j). Preserves unrelated query parameters while
// updating ?s= and ?edit= so shell navigation and section links compose.
'use client';

import { useCallback } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';

export function useSectionParam(sectionIds: readonly string[], fallback: string) {
  const router = useRouter();
  const searchParams = useSearchParams();
  const raw = searchParams.get('s');
  const activeSection = raw && sectionIds.includes(raw) ? raw : fallback;
  const editing = searchParams.get('edit') === '1';

  const setSection = useCallback((id: string, edit = false) => {
    const next = new URLSearchParams(searchParams.toString());
    next.set('tab', 'profile');
    next.set('s', id);
    if (edit) next.set('edit', '1');
    else next.delete('edit');
    router.push(`?${next.toString()}`, { scroll: false });
  }, [router, searchParams]);

  const setEditing = useCallback((edit: boolean) => {
    const next = new URLSearchParams(searchParams.toString());
    next.set('tab', 'profile');
    next.set('s', activeSection);
    if (edit) next.set('edit', '1');
    else next.delete('edit');
    router.replace(`?${next.toString()}`, { scroll: false });
  }, [activeSection, router, searchParams]);

  return { activeSection, editing, setSection, setEditing };
}
