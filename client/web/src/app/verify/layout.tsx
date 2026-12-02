import type { Metadata } from 'next';

export const metadata: Metadata = {
  title: { absolute: 'Verify an AARVETHU Certificate | Public Check' },
  description: 'Check whether an AARVETHU course completion or student membership certificate is genuine. Public check by certificate code.',
  alternates: { canonical: '/verify' },
  openGraph: {
    type: 'website',
    title: 'Verify an AARVETHU Certificate | Public Check',
    description: 'Check whether an AARVETHU certificate is genuine by its code.',
    url: '/verify',
  },
  twitter: { card: 'summary_large_image' },
};

export default function VerifyLayout({ children }: { children: React.ReactNode }) {
  return children;
}
