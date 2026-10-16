import type { Metadata } from 'next';

export const metadata: Metadata = {
  title: { absolute: 'College & Education Partnerships in India | AARVETHU' },
  description: 'Partner with AARVETHU as a college, admissions guide, learning partner or career partner to support students through their college journey.',
  alternates: { canonical: '/partner' },
  openGraph: {
    type: 'website',
    title: 'College & Education Partnerships in India | AARVETHU',
    description: 'Partner with AARVETHU as a college, admissions guide, learning partner or career partner to support students through their college journey.',
    url: '/partner',
  },
  twitter: { card: 'summary_large_image' },
};

export default function PartnerLayout({ children }: { children: React.ReactNode }) {
  return children;
}
