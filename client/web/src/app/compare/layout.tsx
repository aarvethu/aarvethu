import type { Metadata } from 'next';

export const metadata: Metadata = {
  title: { absolute: 'Compare Colleges | Fees, Seats & Placements | AARVETHU' },
  description: 'Sign in to compare colleges side by side on AARVETHU. Review course fees, available seats, placements and college scores before applying.',
  robots: { index: false, follow: true },
  alternates: { canonical: '/compare' },
  openGraph: {
    type: 'website',
    title: 'Compare Colleges | Fees, Seats & Placements | AARVETHU',
    description: 'Sign in to compare colleges side by side on AARVETHU. Review course fees, available seats, placements and college scores before applying.',
    url: '/compare',
  },
  twitter: { card: 'summary_large_image' },
};

export default function CompareLayout({ children }: { children: React.ReactNode }) {
  return children;
}
