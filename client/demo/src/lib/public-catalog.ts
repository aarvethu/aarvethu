import { cache } from 'react';
import type { DB } from '@/domain/types';
import type { CollegeDetail } from '@/hooks/use-college-detail';
import type { CollegeCard } from '@/hooks/use-colleges';
import type { PlatformStats } from '@/hooks/use-platform-stats';
import type { CategoryCount } from '@/hooks/use-college-categories';
import type { SearchFacets } from '@/hooks/use-search-facets';
import type { LandingPartner } from '@/hooks/use-partners';
import type { LandingHero } from '@/hooks/use-landing-hero';
import { seed, DEMO_SEED_NOW } from '@/data/seed';
import * as demo from '@/lib/demo-data';

export interface CollegeSitemapEntry {
  seo_slug: string;
  updated_at: string;
}

export interface LandingColleges {
  colleges: CollegeCard[];
  count: number;
}

let serverDb: DB | null = null;
function demoDb(): DB {
  if (!serverDb) serverDb = seed(DEMO_SEED_NOW, 'busy');
  return serverDb;
}

export const getPublicCollege = cache(async (identifier: string): Promise<CollegeDetail | null> => {
  const db = demoDb();
  const key = decodeURIComponent(identifier);
  const college = db.colleges.find((c) => c.id === key || c.slug === key);
  if (!college || !college.published || college.deleted) return null;
  return demo.collegeDetail(db, college);
});

export async function getPublicCollegeSitemap(): Promise<CollegeSitemapEntry[]> {
  const db = demoDb();
  return demo.visibleColleges(db).map((c) => ({ seo_slug: c.slug, updated_at: new Date(c.createdAt).toISOString() }));
}

export const getPublicCareerHubEnabled = cache(async (): Promise<boolean> => {
  return demoDb().flags.career_hub;
});

export async function getLandingColleges(): Promise<LandingColleges | null> {
  const payload = demo.listColleges(demoDb(), new URLSearchParams('sort=rating&limit=8'));
  return payload;
}

export async function getLandingPlatformStats(): Promise<PlatformStats | null> {
  return demo.collegeStats(demoDb());
}

export async function getLandingCategories(): Promise<CategoryCount[] | null> {
  return demo.collegeCategories(demoDb());
}

export async function getLandingSearchFacets(): Promise<SearchFacets | null> {
  return demo.collegeFacets(demoDb());
}

export async function getLandingPartners(): Promise<LandingPartner[] | null> {
  return demo.landingPartners(demoDb());
}

export async function getLandingHero(): Promise<LandingHero | null> {
  return demo.landingHero(demoDb());
}
