import type { Metadata } from 'next';

export const metadata: Metadata = {
  title: { absolute: 'About AARVETHU | Transparent College Admissions in India' },
  description: 'Learn how AARVETHU connects students and colleges through verified profiles, college comparison, labelled sponsorships and transparent admissions.',
  alternates: { canonical: '/about' },
  openGraph: {
    type: 'website',
    title: 'About AARVETHU | Transparent College Admissions in India',
    description: 'Learn how AARVETHU connects students and colleges through verified profiles, college comparison, labelled sponsorships and transparent admissions.',
    url: '/about',
  },
  twitter: { card: 'summary_large_image' },
};

export default function AboutLayout({ children }: { children: React.ReactNode }) {
  return children;
}
