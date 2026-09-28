import { cache } from 'react';
import type { CollegeDetail } from '@/hooks/use-college-detail';
import type { CollegeCard } from '@/hooks/use-colleges';
import type { PlatformStats } from '@/hooks/use-platform-stats';
import type { CategoryCount } from '@/hooks/use-college-categories';
import type { SearchFacets } from '@/hooks/use-search-facets';
import type { LandingPartner } from '@/hooks/use-partners';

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
    console.error(error);
    return null;
  }
}

export const getPublicCollege = cache(async (identifier: string): Promise<CollegeDetail | null> => {
  const payload = await publicFetch<{ college: CollegeDetail }>(`/colleges/${encodeURIComponent(identifier)}`);
  return payload?.college ?? null;
});

export async function getPublicCollegeSitemap(): Promise<CollegeSitemapEntry[]> {
  const payload = await publicFetch<{ colleges: CollegeSitemapEntry[] }>('/colleges/sitemap');
  return payload?.colleges ?? [];
}

// ── Landing-page payloads (ISR, revalidate 60) ──────────────────────────────
// The landing page renders these server-side and hands each payload to its
// client hook as initialData, so N visitors cost at most one upstream read per
// TTL instead of five uncached client calls per visitor (§5.2). A null result
// falls back to the client hook fetching normally.

export async function getLandingColleges(): Promise<LandingColleges | null> {
  return publicFetch<LandingColleges>('/colleges?sort=rating&limit=4', 60);
}

export async function getLandingPlatformStats(): Promise<PlatformStats | null> {
  const payload = await publicFetch<{ stats: PlatformStats }>('/colleges/stats', 60);
  return payload?.stats ?? null;
}

export async function getLandingCategories(): Promise<CategoryCount[] | null> {
  const payload = await publicFetch<{ categories: CategoryCount[] }>('/colleges/categories', 60);
  return payload?.categories ?? null;
}

export async function getLandingSearchFacets(): Promise<SearchFacets | null> {
  const payload = await publicFetch<{ facets: SearchFacets }>('/colleges/facets', 60);
  return payload?.facets ?? null;
}

export async function getLandingPartners(): Promise<LandingPartner[] | null> {
  const payload = await publicFetch<{ partners: LandingPartner[] }>('/partners', 60);
  return payload?.partners ?? null;
}
