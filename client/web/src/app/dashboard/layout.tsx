import type { Metadata } from 'next';

export const metadata: Metadata = {
  title: { absolute: 'Dashboard | AARVETHU' },
  description: 'Dashboard workspace for your AARVETHU account and college admissions activity.',
  robots: { index: false, follow: true },
  alternates: { canonical: '/dashboard' },
  openGraph: {
    type: 'website',
    title: 'Dashboard | AARVETHU',
    description: 'Dashboard workspace for your AARVETHU account and college admissions activity.',
    url: '/dashboard',
  },
  twitter: { card: 'summary_large_image' },
};

export default function DashboardLayout({ children }: { children: React.ReactNode }) {
  return children;
}
