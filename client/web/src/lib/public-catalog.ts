import { cache } from 'react';
import type { CollegeDetail } from '@/hooks/use-college-detail';

const apiOrigin = (process.env.INTERNAL_API_URL || process.env.NEXT_PUBLIC_API_URL || 'http://localhost:8080/api').replace(/\/$/, '');

export interface CollegeSitemapEntry {
  seo_slug: string;
  updated_at: string;
}

async function publicFetch<T>(path: string): Promise<T | null> {
  try {
    const response = await fetch(`${apiOrigin}${path}`, { next: { revalidate: 300 } });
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
