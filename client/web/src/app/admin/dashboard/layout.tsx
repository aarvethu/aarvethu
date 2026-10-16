import type { Metadata } from 'next';

export const metadata: Metadata = {
  title: { absolute: 'Admin Dashboard | AARVETHU' },
  description: 'Admin Dashboard workspace for your AARVETHU account and college admissions activity.',
  robots: { index: false, follow: true },
  alternates: { canonical: '/admin/dashboard' },
  openGraph: {
    type: 'website',
    title: 'Admin Dashboard | AARVETHU',
    description: 'Admin Dashboard workspace for your AARVETHU account and college admissions activity.',
    url: '/admin/dashboard',
  },
  twitter: { card: 'summary_large_image' },
};

export default function AdminDashboardLayout({ children }: { children: React.ReactNode }) {
  return children;
}
