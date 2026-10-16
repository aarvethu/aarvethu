import type { Metadata } from 'next';

export const metadata: Metadata = {
  title: { absolute: 'Register as an Admissions Guide | AARVETHU' },
  description: 'Create an AARVETHU Guide account to help students navigate college choices and admissions questions.',
  robots: { index: false, follow: true },
  alternates: { canonical: '/guide-register' },
  openGraph: {
    type: 'website',
    title: 'Register as an Admissions Guide | AARVETHU',
    description: 'Create an AARVETHU Guide account to help students navigate college choices and admissions questions.',
    url: '/guide-register',
  },
  twitter: { card: 'summary_large_image' },
};

export default function GuideRegisterLayout({ children }: { children: React.ReactNode }) {
  return children;
}
