import type { Metadata } from 'next';

export const metadata: Metadata = {
  title: { absolute: 'How College Admissions Work on AARVETHU | Six Steps' },
  description: 'Explore the AARVETHU college admissions journey: discover colleges, compare fees and placements, verify seat information, apply, track and enrol.',
  alternates: { canonical: '/how-it-works' },
  openGraph: {
    type: 'website',
    title: 'How College Admissions Work on AARVETHU | Six Steps',
    description: 'Explore the AARVETHU college admissions journey: discover colleges, compare fees and placements, verify seat information, apply, track and enrol.',
    url: '/how-it-works',
  },
  twitter: { card: 'summary_large_image' },
};

export default function HowItWorksLayout({ children }: { children: React.ReactNode }) {
  return children;
}
