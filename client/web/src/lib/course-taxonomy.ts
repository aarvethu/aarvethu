// course-taxonomy.ts — the PURE derivations of the platform-owned course
// taxonomy (server migration 086).
//
// Deliberately separate from the hook (hooks/use-course-definitions.ts) and free
// of any import, so it can be unit-tested with `node --test` exactly like
// lib/search-policy.ts and lib/college-email.ts — the other pure policy modules
// in this client.
//
// Why pure functions and not JSX labels: four surfaces render a course (college
// console, public profile, apply wizard, search filters) and each derives the
// displayed text from the same three fields. A formula that drifts between them
// is exactly the class of bug this migration removed, so the formula lives in one
// place and every surface calls it.

/** The closed level vocabulary (migration 086's CHECK constraint). */
export type CourseLevel = 'ug' | 'pg' | 'diploma' | 'phd';

/** One row of catalog.course_definitions. */
export interface CourseDefinition {
  id: string;
  /** Platform-owned top level above degree (migration 109). */
  discipline: string;
  degree: string;
  branch: string;
  shortform: string;
  level: CourseLevel;
  duration: string;
  active: boolean;
  sort_order: number;
  /** Colleges currently offering this definition (informational). */
  offering_count?: number;
}

/**
 * courseDisplayName derives a course's display name from degree + shortform.
 *
 * This is the ONLY formula for a course name on the platform: it matches the
 * server's `degree || ' ' || shortform` derivation in the course write path and
 * in migration 086's derived mirrors. Nothing is ever typed.
 */
export function courseDisplayName(def: Pick<CourseDefinition, 'degree' | 'shortform'>): string {
  if (!def.degree) return def.shortform ?? '';
  if (!def.shortform) return def.degree;
  return `${def.degree} ${def.shortform}`;
}

/**
 * disciplinesIn returns the distinct disciplines present in the ACTIVE
 * taxonomy, sorted — the parent level of the degree cascade (migration 109).
 */
export function disciplinesIn(definitions: CourseDefinition[]): string[] {
  const set = new Set<string>();
  for (const d of definitions) {
    if (d.active && d.discipline) set.add(d.discipline);
  }
  return [...set].sort((a, b) => a.localeCompare(b));
}

/**
 * degreesIn returns the distinct degrees present in the ACTIVE taxonomy, sorted.
 * Pass a discipline to scope the list to that discipline's degrees.
 */
export function degreesIn(definitions: CourseDefinition[], discipline?: string): string[] {
  const set = new Set<string>();
  for (const d of definitions) {
    if (d.active && (!discipline || d.discipline === discipline)) set.add(d.degree);
  }
  return [...set].sort((a, b) => a.localeCompare(b));
}

/**
 * branchesForDegree returns the distinct branches under one degree, sorted.
 *
 * Scoping branches to a degree is what makes degree + branch a real identity
 * rather than two independent labels: "Computer Science" means the B.Tech
 * programme here, and passing an unknown degree returns NOTHING rather than
 * falling back to every branch.
 */
export function branchesForDegree(
  definitions: CourseDefinition[],
  degree: string,
  discipline?: string,
): string[] {
  const set = new Set<string>();
  for (const d of definitions) {
    if (d.active && d.degree === degree && (!discipline || d.discipline === discipline)) set.add(d.branch);
  }
  return [...set].sort((a, b) => a.localeCompare(b));
}

/** coursesByDegree groups the active taxonomy for a degree-first cascade. */
export function coursesByDegree(
  definitions: CourseDefinition[],
): { degree: string; courses: CourseDefinition[] }[] {
  const map = new Map<string, CourseDefinition[]>();
  for (const d of definitions) {
    if (!d.active) continue;
    const list = map.get(d.degree) ?? [];
    list.push(d);
    map.set(d.degree, list);
  }
  return [...map.entries()]
    .map(([degree, courses]) => ({
      degree,
      courses: [...courses].sort((a, b) => a.shortform.localeCompare(b.shortform)),
    }))
    .sort((a, b) => a.degree.localeCompare(b.degree));
}

/**
 * isTaxonomyValue reports whether a stored student preference still names
 * something in the live taxonomy.
 *
 * `student_preferences.degree` / `.interest_course` are free strings in columns
 * that predate this taxonomy, so they can hold a value the platform no longer
 * offers ("Btech", "Computer Science Engg"). Rather than silently keeping a
 * picker with a stale option selected — or crashing — the profile treats it as
 * unset and asks again. This is the one place a legacy free-text value is read.
 */
export function isTaxonomyValue(
  definitions: CourseDefinition[],
  degree: string,
  branch: string,
): boolean {
  return definitions.some((d) => d.active && d.degree === degree && d.branch === branch);
}