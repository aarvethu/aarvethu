// use-landing-hero.ts — public landing hero image (GET /api/landing/hero).
//
// The hero is DB-backed platform content (system.landing_assets) managed by the
// Super Admin console, so the query is cached generously — it only changes when
// an admin uploads/removes it. `image_url` is empty when no upload exists; the
// landing view falls back to the static /images/hero-campus.webp.
'use client';
import { useQuery } from '@tanstack/react-query';
import { api } from '@/lib/api-client';

export interface LandingHero {
  object_key?: string;
  image_url: string;
  width?: number;
  height?: number;
  uploaded: boolean;
  updated_at?: string;
}

const FIVE_MINUTES = 5 * 60 * 1000;

export function useLandingHero(initialData?: LandingHero, staleTime = FIVE_MINUTES) {
  return useQuery<{ hero: LandingHero }>({
    queryKey: ['landing-hero'],
    queryFn: () => api('/landing/hero'),
    initialData: initialData ? { hero: initialData } : undefined,
    staleTime,
  });
}
