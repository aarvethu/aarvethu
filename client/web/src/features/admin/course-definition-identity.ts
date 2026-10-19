// features/admin/course-definition-identity.ts — the client copy of the course
// definition's case/punctuation-insensitive identity (migration 089).
//
// The Super-Admin Course Catalog used to compare with toLowerCase().includes(),
// so "Computer Science" and "computer science" rendered as one row while
// PostgreSQL's byte-wise UNIQUE accepted both. The console now pre-flights a
// save against the list it already holds and refuses a look-alike with the
// exact wording the server would return.
//
// This is an EARLY, friendly check only — it is not authorization. The server
// remains authoritative: ValidateCourseDefinition + the 089 functional unique
// indexes reject a curl caller that never loads this module. Keep the two
// fingerprints in lockstep with server/migrations/089.
//
// The degree fingerprint deliberately strips non-alphanumerics (B.Tech, BTech,
// B-Tech and B Tech are one degree); the branch is only lower+trim, because it
// is free prose where punctuation can be meaningful. This mirrors the SQL
// exactly:
//
//   regexp_replace(lower(btrim(degree)), '[^a-z0-9]', '', 'g')
//   lower(btrim(branch))
//   upper(btrim(shortform))

export function degreeFingerprint(degree: string): string {
  return degree.toLowerCase().replace(/[^a-z0-9]/g, '');
}

export function normalizeBranch(branch: string): string {
  return branch.trim().toLowerCase();
}

export function normalizeShortform(shortform: string): string {
  return shortform.trim().toUpperCase();
}

export interface DefinitionIdentity {
  id?: string;
  degree: string;
  branch: string;
  shortform: string;
}

// The two messages must match server/internal/domain/catalog.CourseDefinitionConflict
// verbatim: the user should not see one sentence from the pre-flight and a
// different one when the server wins a race.
export const COURSE_TRIPLE_CONFLICT =
  'That degree, branch and shortform combination already exists.';
export const COURSE_SHORTFORM_CONFLICT =
  'That shortform is already used under this degree. Pick a different one.';

// courseDefinitionConflict returns the server's conflict message when candidate
// is equivalent (under the 089 identity) to any existing definition, else null.
// `candidate.id` is compared so editing a definition does not conflict with
// itself. Ordering mirrors the database: the (degree, branch, shortform) triple
// is checked before the (degree, shortform) pair, so a full-triple match reports
// the more specific mistake.
export function courseDefinitionConflict(
  candidate: DefinitionIdentity,
  existing: readonly DefinitionIdentity[],
): string | null {
  const degree = degreeFingerprint(candidate.degree);
  const shortform = normalizeShortform(candidate.shortform);
  const branch = normalizeBranch(candidate.branch);

  for (const def of existing) {
    if (candidate.id && def.id === candidate.id) continue;
    if (degreeFingerprint(def.degree) !== degree) continue;
    if (normalizeShortform(def.shortform) !== shortform) continue;
    if (normalizeBranch(def.branch) === branch) return COURSE_TRIPLE_CONFLICT;
    return COURSE_SHORTFORM_CONFLICT;
  }
  return null;
}