import type { Metadata } from 'next';

export const metadata: Metadata = {
  title: { absolute: 'College Onboarding | AARVETHU' },
  description: 'College Onboarding workspace for your AARVETHU account and college admissions activity.',
  robots: { index: false, follow: true },
  alternates: { canonical: '/college/onboarding' },
  openGraph: {
    type: 'website',
    title: 'College Onboarding | AARVETHU',
    description: 'College Onboarding workspace for your AARVETHU account and college admissions activity.',
    url: '/college/onboarding',
  },
  twitter: { card: 'summary_large_image' },
};

export default function CollegeOnboardingLayout({ children }: { children: React.ReactNode }) {
  return children;
}
