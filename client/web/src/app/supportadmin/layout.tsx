import type { Metadata } from 'next';

export const metadata: Metadata = {
  title: { absolute: 'Support | AARVETHU' },
  robots: { index: false, follow: false },
  openGraph: {
    type: 'website',
    title: 'Support | AARVETHU',
  },
  twitter: { card: 'summary_large_image' },
};

export default function SupportAdminLayout({ children }: { children: React.ReactNode }) {
  return children;
}
