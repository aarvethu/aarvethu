import type { Metadata } from 'next';

export const metadata: Metadata = {
  title: { absolute: 'Create a student account | AARVETHU' },
  description: 'Create your AARVETHU student account with a verified mobile number.',
  robots: { index: false, follow: false },
  alternates: { canonical: '/register' },
  openGraph: {
    type: 'website',
    title: 'Create a student account | AARVETHU',
    description: 'Create your AARVETHU student account with a verified mobile number.',
    url: '/register',
  },
  twitter: { card: 'summary_large_image' },
};

export default function RegisterLayout({ children }: { children: React.ReactNode }) {
  return children;
}
