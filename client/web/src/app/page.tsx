// Landing page — server component (ISR, revalidate 60).
//
// §6.1c user-directed deviation (home ditto redesign #2, 2026-09-11): the home
// page is a DITTO of an uploaded image, superseding the §6.1b hero. The pixel
// markup lives in landing-view.tsx (unchanged).
//
// §5.2 landing amplification fix: this server component reads the four public
// payloads with a 60s revalidate and hands them to the client view as
// initialData, so N visitors cost at most one upstream read per TTL instead of
// five uncached client calls each. The client hooks render immediately and do
// not re-fetch on mount.
import type { Metadata } from 'next';
import LandingView from './landing-view';
import {
  getLandingColleges,
  getLandingPlatformStats,
  getLandingCategories,
  getLandingPartners,
  getLandingHero,
} from '@/lib/public-catalog';

export const revalidate = 60;

// Homepage SEO (editorial redesign 2026-10-15): the brand-led title/description
// from the updated route head, self-canonical. The root layout keeps the
// platform defaults; this route overrides them for the landing URL.
const HOME_TITLE = 'AARVETHU | College Admissions & College Comparison India';
const HOME_DESC =
  'Discover verified colleges across India with AARVETHU. Compare courses, fees, seats and placements, then follow a guided college application journey.';

export const metadata: Metadata = {
  title: { absolute: HOME_TITLE },
  description: HOME_DESC,
  alternates: { canonical: '/' },
  openGraph: { type: 'website', title: HOME_TITLE, description: HOME_DESC, url: '/' },
  twitter: { card: 'summary_large_image' },
};

export default async function LandingPage() {
  const [colleges, stats, categories, partners, hero] = await Promise.all([
    getLandingColleges(),
    getLandingPlatformStats(),
    getLandingCategories(),
    getLandingPartners(),
    getLandingHero(),
  ]);

  return (
    <LandingView
      initialColleges={colleges?.colleges}
      initialStats={stats}
      initialCategories={categories}
      initialPartners={partners}
      initialHero={hero}
    />
  );
}
