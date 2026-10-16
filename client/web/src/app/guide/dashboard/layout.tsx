import type { Metadata } from 'next';

export const metadata: Metadata = {
  title: { absolute: 'Guide Dashboard | AARVETHU' },
  description: 'Guide Dashboard workspace for your AARVETHU account and college admissions activity.',
  robots: { index: false, follow: true },
  alternates: { canonical: '/guide/dashboard' },
  openGraph: {
    type: 'website',
    title: 'Guide Dashboard | AARVETHU',
    description: 'Guide Dashboard workspace for your AARVETHU account and college admissions activity.',
    url: '/guide/dashboard',
  },
  twitter: { card: 'summary_large_image' },
};

export default function GuideDashboardLayout({ children }: { children: React.ReactNode }) {
  return children;
}
