import { cache } from 'react';
import type { CollegeDetail } from '@/hooks/use-college-detail';
import type { CollegeCard } from '@/hooks/use-colleges';
import type { PlatformStats } from '@/hooks/use-platform-stats';
import type { CategoryCount } from '@/hooks/use-college-categories';
import type { SearchFacets } from '@/hooks/use-search-facets';
import type { LandingPartner } from '@/hooks/use-partners';
import type { LandingHero } from '@/hooks/use-landing-hero';

const apiOrigin = (process.env.INTERNAL_API_URL || process.env.NEXT_PUBLIC_API_URL || 'http://localhost:8080/api').replace(/\/$/, '');

export interface CollegeSitemapEntry {
  seo_slug: string;
  updated_at: string;
}

export interface LandingColleges {
  colleges: CollegeCard[];
  count: number;
}

async function publicFetch<T>(path: string, revalidate = 300): Promise<T | null> {
  try {
    const response = await fetch(`${apiOrigin}${path}`, { next: { revalidate } });
    if (response.status === 404) return null;
    if (!response.ok) throw new Error(`public catalog request failed: ${response.status}`);
    return response.json() as Promise<T>;
  } catch (error) {
    // Keep the endpoint in the log line; a bare `console.error(error)` lost the
    // context of which public read failed.
    console.error('[public-catalog]', path, error);
    return null;
  }
}

// warnEmptyRail surfaces a 2xx-but-empty public rail in the server-function log
// (Vercel). A dark catalog is a legitimate HTTP 200 with an empty array, so it
// produced no error on any surface (2026-09-30b); one line per ISR regeneration
// is that missing signal. The browser console stays quiet on purpose — an empty
// catalog renders the honest Lumina empty state (a recorded decision, not an
// oversight).
function warnEmptyRail(path: string, detail: string): void {
  console.warn(
    `[public-catalog] ${path} returned an empty payload (${detail}) — the public catalog may be dark; see docs/DEPLOYMENT.md §5`,
  );
}

export const getPublicCollege = cache(async (identifier: string): Promise<CollegeDetail | null> => {
  const payload = await publicFetch<{ college: CollegeDetail }>(`/colleges/${encodeURIComponent(identifier)}`);
  return payload?.college ?? null;
});

export async function getPublicCollegeSitemap(): Promise<CollegeSitemapEntry[]> {
  const payload = await publicFetch<{ colleges: CollegeSitemapEntry[] }>('/colleges/sitemap');
  return payload?.colleges ?? [];
}

// Module release flags are signed-in-only today, so this read fails closed
// (false) when the sitemap runs without a session and /careers stays omitted.
export const getPublicCareerHubEnabled = cache(async (): Promise<boolean> => {
  try {
    const response = await fetch(`${apiOrigin}/modules`, { next: { revalidate: 60 } });
    if (!response.ok) return false;
    const payload = (await response.json()) as { modules?: { key: string; enabled: boolean }[] };
    return payload.modules?.some((m) => m.key === 'career_hub' && m.enabled) === true;
  } catch {
    return false;
  }
});

// ── Landing-page payloads (ISR, revalidate 60) ──────────────────────────────
// The landing page renders these server-side and hands each payload to its
// client hook as initialData, so N visitors cost at most one upstream read per
// TTL instead of five uncached client calls per visitor (§5.2). A null result
// falls back to the client hook fetching normally.

export async function getLandingColleges(): Promise<LandingColleges | null> {
  const payload = await publicFetch<LandingColleges>('/colleges?sort=rating&limit=8', 60);
  if (payload && payload.colleges.length === 0) warnEmptyRail('/colleges', 'colleges: 0');
  return payload;
}

export async function getLandingPlatformStats(): Promise<PlatformStats | null> {
  const payload = await publicFetch<{ stats: PlatformStats }>('/colleges/stats', 60);
  if (payload && payload.stats.verified_colleges === 0) {
    warnEmptyRail('/colleges/stats', 'verified_colleges: 0');
  }
  return payload?.stats ?? null;
}

export async function getLandingCategories(): Promise<CategoryCount[] | null> {
  const payload = await publicFetch<{ categories: CategoryCount[] }>('/colleges/categories', 60);
  if (payload && payload.categories.length === 0) warnEmptyRail('/colleges/categories', 'categories: 0');
  return payload?.categories ?? null;
}

export async function getLandingSearchFacets(): Promise<SearchFacets | null> {
  const payload = await publicFetch<{ facets: SearchFacets }>('/colleges/facets', 60);
  if (payload) {
    const { ownership, course_level, states } = payload.facets;
    if (
      (ownership?.length ?? 0) === 0 &&
      (course_level?.length ?? 0) === 0 &&
      (states?.length ?? 0) === 0
    ) {
      warnEmptyRail('/colleges/facets', 'facets: empty');
    }
  }
  return payload?.facets ?? null;
}

export async function getLandingPartners(): Promise<LandingPartner[] | null> {
  const payload = await publicFetch<{ partners: LandingPartner[] }>('/partners', 60);
  // A 200-with-empty-array is silent (2026-09-30b lesson). This one line
  // distinguishes "admin intentionally emptied a rail" from a DB/seed problem.
  if (payload && payload.partners.length === 0) warnEmptyRail('/partners', 'partners: 0');
  // A rail with rows but zero uploaded logos renders the static fallback tiles,
  // which reads as "my upload did not land" while the admin console (unoptimized
  // <Image>) shows the logo. Log it once per ISR refresh so the R2/presign path
  // and the next.config.js image-host allowlist are triageable from Vercel logs.
  if (payload && payload.partners.length > 0 && payload.partners.every((p) => !p.uploaded)) {
    console.warn(
      `[public-catalog] /partners returned ${payload.partners.length} rows but 0 uploaded logos — check R2 credentials/presign and the next.config.js image host allowlist; see docs/DEPLOYMENT.md §5`,
    );
  }
  return payload?.partners ?? null;
}

export async function getLandingHero(): Promise<LandingHero | null> {
  const payload = await publicFetch<{ hero: LandingHero }>('/landing/hero', 60);
  return payload?.hero ?? null;
}
