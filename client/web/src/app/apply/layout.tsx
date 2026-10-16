import type { Metadata } from 'next';

export const metadata: Metadata = {
  title: { absolute: 'Apply | AARVETHU' },
  description: 'Apply workspace for your AARVETHU account and college admissions activity.',
  robots: { index: false, follow: true },
  alternates: { canonical: '/apply' },
  openGraph: {
    type: 'website',
    title: 'Apply | AARVETHU',
    description: 'Apply workspace for your AARVETHU account and college admissions activity.',
    url: '/apply',
  },
  twitter: { card: 'summary_large_image' },
};

export default function ApplyLayout({ children }: { children: React.ReactNode }) {
  return children;
}
