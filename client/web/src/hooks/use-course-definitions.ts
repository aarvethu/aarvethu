// use-course-definitions.ts — fetch hook for the platform-owned course taxonomy
// (GET /api/course-definitions, server migration 086).
//
// This is the ONE vocabulary every course surface on the platform reads:
//
//   • the college console's add-course form (two selects — a college can no
//     longer type a course, only pick one),
//   • the apply wizard's course picker labels,
//   • the student preference cascade (degree → course),
//   • the search filters' degree/branch options.
//
// It used to be six divergent copies of a free-text list (lib/india.ts's
// STREAM_DEGREE_COURSE plus whatever each college typed into `department`), and
// that is exactly why the search filters disagreed with their own counts. Reading
// the taxonomy once, here, is what keeps those surfaces in agreement — and it
// means a Super Admin adding a course in the Course Catalog console needs no
// client release for it to appear.
import { useQuery } from '@tanstack/react-query';
import { api } from '@/lib/api-client';
import type { CourseDefinition } from '@/lib/course-taxonomy';

// The derivation helpers live in a pure, import-free module so they can be
// unit-tested with `node --test` (lib/course-taxonomy.test.ts) and so no surface
// can invent its own name formula. Re-exported here because callers already
// import this hook.
export {
  branchesForDegree, courseDisplayName, coursesByDegree, degreesIn, disciplinesIn, isTaxonomyValue,
} from '@/lib/course-taxonomy';
export type { CourseDefinition, CourseLevel } from '@/lib/course-taxonomy';

interface CourseDefinitionsResponse {
  definitions: CourseDefinition[];
  levels: Record<string, string>;
  level_order: string[];
}

// LEVEL_LABELS is the fallback used only before the first response arrives (and
// if the server is unreachable). After that the server's own labels are used, so
// renaming a level never needs a client release.
const FALLBACK_LEVEL_LABELS: Record<string, string> = {
  ug: 'Undergraduate',
  pg: 'Postgraduate',
  diploma: 'Diploma',
  phd: 'Doctorate',
};

const FALLBACK_LEVEL_ORDER: string[] = ['ug', 'pg', 'diploma', 'phd'];

/**
 * useCourseDefinitions fetches the ACTIVE taxonomy.
 *
 * active-only is deliberate: a retired definition must disappear from every
 * picker, while the Super Admin console reads the admin sibling of this endpoint
 * to see retired rows together with their offering counts.
 */
export function useCourseDefinitions(initialData?: CourseDefinition[]) {
  return useQuery<{
    definitions: CourseDefinition[];
    levels: Record<string, string>;
    level_order: string[];
  }>({
    queryKey: ['course-definitions'],
    queryFn: async () => {
      const res = await api<CourseDefinitionsResponse>('/course-definitions');
      return {
        definitions: res.definitions ?? [],
        levels: res.levels ?? FALLBACK_LEVEL_LABELS,
        level_order: res.level_order ?? FALLBACK_LEVEL_ORDER,
      };
    },
    initialData: initialData
      ? {
          definitions: initialData,
          levels: FALLBACK_LEVEL_LABELS,
          level_order: FALLBACK_LEVEL_ORDER,
        }
      : undefined,
    // The taxonomy changes only when a Super Admin edits it, and the server
    // memoizes it for a minute — 5 minutes client-side is the same trade the
    // other public catalog reads make and keeps it off every page load.
    staleTime: 5 * 60_000,
  });
}