import type { Metadata } from 'next';

export const metadata: Metadata = {
  title: { absolute: 'Super Admin | AARVETHU' },
  robots: { index: false, follow: false },
  openGraph: {
    type: 'website',
    title: 'Super Admin | AARVETHU',
  },
  twitter: { card: 'summary_large_image' },
};

export default function SuperAdminLayout({ children }: { children: React.ReactNode }) {
  return children;
}
