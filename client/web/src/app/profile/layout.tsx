import type { Metadata } from 'next';

export const metadata: Metadata = {
  title: { absolute: 'Profile | AARVETHU' },
  description: 'Profile workspace for your AARVETHU account and college admissions activity.',
  robots: { index: false, follow: true },
  alternates: { canonical: '/profile' },
  openGraph: {
    type: 'website',
    title: 'Profile | AARVETHU',
    description: 'Profile workspace for your AARVETHU account and college admissions activity.',
    url: '/profile',
  },
  twitter: { card: 'summary_large_image' },
};

export default function ProfileLayout({ children }: { children: React.ReactNode }) {
  return children;
}
