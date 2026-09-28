// use-partners.ts — public landing-partner rails (GET /api/partners).
//
// The rails are DB-backed platform content (system.landing_partners) managed by
// the Super Admin console, so the query is cached generously — it only changes
// when an admin edits it (§6.1y).
'use client';
import { useQuery } from '@tanstack/react-query';
import { api } from '@/lib/api-client';

export interface LandingPartner {
  id: string;
  kind: 'learning' | 'career';
  title: string;
  website_url: string;
  image_url: string;
  image_path?: string;
  width?: number;
  height?: number;
  position: number;
  uploaded: boolean;
  updated_at: string;
}

const TEN_MINUTES = 10 * 60 * 1000;

export function useLandingPartners(initialData?: LandingPartner[], staleTime = TEN_MINUTES) {
  return useQuery<{ partners: LandingPartner[] }>({
    queryKey: ['landing-partners'],
    queryFn: () => api('/partners'),
    initialData: initialData ? { partners: initialData } : undefined,
    staleTime,
  });
}
