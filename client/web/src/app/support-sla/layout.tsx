import type { Metadata } from 'next';

export const metadata: Metadata = {
  title: { absolute: 'Service Levels & Timelines | AARVETHU' },
  description: 'The timelines AARVETHU works to for college review, support response, refunds and appeals.',
  alternates: { canonical: '/support-sla' },
  openGraph: {
    type: 'website',
    title: 'Service Levels & Timelines | AARVETHU',
    description: 'The timelines AARVETHU works to for college review, support response, refunds and appeals.',
    url: '/support-sla',
  },
  twitter: { card: 'summary_large_image' },
};

export default function SupportSlaLayout({ children }: { children: React.ReactNode }) {
  return children;
}
