import type { Metadata } from 'next';

export const metadata: Metadata = {
  title: { absolute: 'Search Colleges in India | Courses, Fees & Seats | AARVETHU' },
  description: 'Sign in to AARVETHU to search colleges by course and location, review verified profiles and explore fees, seats and placement information.',
  robots: { index: false, follow: true },
  alternates: { canonical: '/search' },
  openGraph: {
    type: 'website',
    title: 'Search Colleges in India | Courses, Fees & Seats | AARVETHU',
    description: 'Sign in to AARVETHU to search colleges by course and location, review verified profiles and explore fees, seats and placement information.',
    url: '/search',
  },
  twitter: { card: 'summary_large_image' },
};

export default function SearchLayout({ children }: { children: React.ReactNode }) {
  return children;
}
