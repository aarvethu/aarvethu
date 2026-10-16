import type { Metadata } from 'next';

export const metadata: Metadata = {
  title: { absolute: 'College Cutoff Checker | Entrance Scores | AARVETHU' },
  description: 'Sign in to check your entrance score against available college cutoff information on AARVETHU. Estimates do not guarantee admission.',
  robots: { index: false, follow: true },
  alternates: { canonical: '/cutoff-predictor' },
  openGraph: {
    type: 'website',
    title: 'College Cutoff Checker | Entrance Scores | AARVETHU',
    description: 'Sign in to check your entrance score against available college cutoff information on AARVETHU. Estimates do not guarantee admission.',
    url: '/cutoff-predictor',
  },
  twitter: { card: 'summary_large_image' },
};

export default function CutoffPredictorLayout({ children }: { children: React.ReactNode }) {
  return children;
}
