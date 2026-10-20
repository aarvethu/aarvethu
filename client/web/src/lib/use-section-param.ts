// use-section-param.ts — deep-linkable section/edit state for the unified
// college profile editor (§6.1j). Preserves unrelated query parameters while
// updating ?s= and ?edit= so shell navigation and section links compose.
'use client';

import { useCallback } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';

// tabId keeps the owning surface's tab intact: the college console uses
// 'profile', while the Super-Admin / Support college-management surfaces host
// the same editor under 'colleges'. Hard-coding 'profile' made an admin edit
// click navigate to an unknown tab (and drop out of the editor).
export function useSectionParam(sectionIds: readonly string[], fallback: string, tabId = 'profile') {
  const router = useRouter();
  const searchParams = useSearchParams();
  const raw = searchParams.get('s');
  const activeSection = raw && sectionIds.includes(raw) ? raw : fallback;
  const editing = searchParams.get('edit') === '1';

  const setSection = useCallback((id: string, edit = false) => {
    const next = new URLSearchParams(searchParams.toString());
    next.set('tab', tabId);
    next.set('s', id);
    if (edit) next.set('edit', '1');
    else next.delete('edit');
    router.push(`?${next.toString()}`, { scroll: false });
  }, [router, searchParams, tabId]);

  const setEditing = useCallback((edit: boolean) => {
    const next = new URLSearchParams(searchParams.toString());
    next.set('tab', tabId);
    next.set('s', activeSection);
    if (edit) next.set('edit', '1');
    else next.delete('edit');
    router.replace(`?${next.toString()}`, { scroll: false });
  }, [activeSection, router, searchParams, tabId]);

  return { activeSection, editing, setSection, setEditing };
}
