import type { Metadata } from 'next';

export const metadata: Metadata = {
  title: { absolute: 'Learning Programmes from Verified Partners | AARVETHU' },
  description: 'Compare test prep, language, design and technology programmes from verified AARVETHU learning partners. Filter by mode, duration and fee.',
  alternates: { canonical: '/learning' },
  openGraph: {
    type: 'website',
    title: 'Learning Programmes from Verified Partners | AARVETHU',
    description: 'Compare test prep, language, design and technology programmes from verified AARVETHU learning partners.',
    url: '/learning',
  },
  twitter: { card: 'summary_large_image' },
};

export default function LearningLayout({ children }: { children: React.ReactNode }) {
  return children;
}
