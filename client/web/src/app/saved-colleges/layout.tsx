import type { Metadata } from 'next';

export const metadata: Metadata = {
  title: { absolute: 'Saved Colleges | AARVETHU' },
  description: 'Saved Colleges workspace for your AARVETHU account and college admissions activity.',
  robots: { index: false, follow: true },
  alternates: { canonical: '/saved-colleges' },
  openGraph: {
    type: 'website',
    title: 'Saved Colleges | AARVETHU',
    description: 'Saved Colleges workspace for your AARVETHU account and college admissions activity.',
    url: '/saved-colleges',
  },
  twitter: { card: 'summary_large_image' },
};

export default function SavedCollegesLayout({ children }: { children: React.ReactNode }) {
  return children;
}
