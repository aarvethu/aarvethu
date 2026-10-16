import type { Metadata } from 'next';

export const metadata: Metadata = {
  title: { absolute: 'Applications | AARVETHU' },
  description: 'Applications workspace for your AARVETHU account and college admissions activity.',
  robots: { index: false, follow: true },
  alternates: { canonical: '/applications' },
  openGraph: {
    type: 'website',
    title: 'Applications | AARVETHU',
    description: 'Applications workspace for your AARVETHU account and college admissions activity.',
    url: '/applications',
  },
  twitter: { card: 'summary_large_image' },
};

export default function ApplicationsLayout({ children }: { children: React.ReactNode }) {
  return children;
}
