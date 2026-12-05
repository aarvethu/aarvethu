// use-tab-param.ts — shared deep-linkable tab state for the role consoles.
// The sidebar and the area both read the ?tab= search param (single source of
// truth in the URL), so clicking a sidebar item highlights it and switches the
// area's content without any lifting of state between the shell and the page.
// Returns the validated active tab plus a setter that pushes ?tab= (scroll:false).

import { useSearchParams } from '@/compat/next-navigation';
import { useCallback } from 'react';
import { useRouter } from '@/compat/next-navigation';

export function useTabParam(tabIds: readonly string[], fallback: string) {
  const router = useRouter();
  const searchParams = useSearchParams();
  const raw = searchParams.get('tab');
  const active = raw && tabIds.includes(raw) ? raw : fallback;

  const setTab = useCallback(
    (id: string) => {
      router.push(`?tab=${id}`, { scroll: false });
    },
    [router]
  );

  return { active, setTab };
}
