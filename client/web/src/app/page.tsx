// Landing page — server component (ISR, revalidate 60).
//
// §6.1c user-directed deviation (home ditto redesign #2, 2026-09-11): the home
// page is a DITTO of an uploaded image, superseding the §6.1b hero. The pixel
// markup lives in landing-view.tsx (unchanged).
//
// §5.2 landing amplification fix: this server component reads the five public
// payloads with a 60s revalidate and hands them to the client view as
// initialData, so N visitors cost at most one upstream read per TTL instead of
// five uncached client calls each. The client hooks render immediately and do
// not re-fetch on mount.
import LandingView from './landing-view';
import {
  getLandingColleges,
  getLandingPlatformStats,
  getLandingCategories,
  getLandingSearchFacets,
  getLandingPartners,
  getLandingHero,
} from '@/lib/public-catalog';

export const revalidate = 60;

export default async function LandingPage() {
  const [colleges, stats, categories, facets, partners, hero] = await Promise.all([
    getLandingColleges(),
    getLandingPlatformStats(),
    getLandingCategories(),
    getLandingSearchFacets(),
    getLandingPartners(),
    getLandingHero(),
  ]);

  return (
    <LandingView
      initialColleges={colleges?.colleges}
      initialStats={stats}
      initialCategories={categories}
      initialFacets={facets}
      initialPartners={partners}
      initialHero={hero}
    />
  );
}
