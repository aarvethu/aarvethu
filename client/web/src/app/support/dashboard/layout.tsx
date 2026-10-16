import type { Metadata } from 'next';

export const metadata: Metadata = {
  title: { absolute: 'Support Dashboard | AARVETHU' },
  description: 'Support Dashboard workspace for your AARVETHU account and college admissions activity.',
  robots: { index: false, follow: true },
  alternates: { canonical: '/support/dashboard' },
  openGraph: {
    type: 'website',
    title: 'Support Dashboard | AARVETHU',
    description: 'Support Dashboard workspace for your AARVETHU account and college admissions activity.',
    url: '/support/dashboard',
  },
  twitter: { card: 'summary_large_image' },
};

export default function SupportDashboardLayout({ children }: { children: React.ReactNode }) {
  return children;
}
