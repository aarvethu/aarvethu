import type { Metadata } from 'next';

export const metadata: Metadata = {
  title: { absolute: 'Internships, Apprenticeships and Jobs | AARVETHU' },
  description: 'Apply to internships, apprenticeships and entry-level jobs from verified AARVETHU career partners. No fee is charged to students.',
  alternates: { canonical: '/careers' },
  openGraph: {
    type: 'website',
    title: 'Internships, Apprenticeships and Jobs | AARVETHU',
    description: 'Apply to internships, apprenticeships and entry-level jobs from verified AARVETHU career partners.',
    url: '/careers',
  },
  twitter: { card: 'summary_large_image' },
};

export default function CareersLayout({ children }: { children: React.ReactNode }) {
  return children;
}
