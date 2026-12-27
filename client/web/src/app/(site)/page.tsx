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
