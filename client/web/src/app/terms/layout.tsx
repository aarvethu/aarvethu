import type { Metadata } from 'next';

export const metadata: Metadata = {
  title: { absolute: 'Terms of Use | AARVETHU' },
  description: 'Read the terms governing use of AARVETHU, including student accounts, college applications, platform services and responsibilities.',
  alternates: { canonical: '/terms' },
  openGraph: {
    type: 'website',
    title: 'Terms of Use | AARVETHU',
    description: 'Read the terms governing use of AARVETHU, including student accounts, college applications, platform services and responsibilities.',
    url: '/terms',
  },
  twitter: { card: 'summary_large_image' },
};

export default function TermsLayout({ children }: { children: React.ReactNode }) {
  return children;
}
