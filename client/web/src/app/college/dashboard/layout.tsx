import type { Metadata } from 'next';

export const metadata: Metadata = {
  title: { absolute: 'College Dashboard | AARVETHU' },
  description: 'College Dashboard workspace for your AARVETHU account and college admissions activity.',
  robots: { index: false, follow: true },
  alternates: { canonical: '/college/dashboard' },
  openGraph: {
    type: 'website',
    title: 'College Dashboard | AARVETHU',
    description: 'College Dashboard workspace for your AARVETHU account and college admissions activity.',
    url: '/college/dashboard',
  },
  twitter: { card: 'summary_large_image' },
};

export default function CollegeDashboardLayout({ children }: { children: React.ReactNode }) {
  return children;
}
