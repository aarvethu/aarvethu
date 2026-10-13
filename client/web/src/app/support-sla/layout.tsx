import type { Metadata } from 'next';

export const metadata: Metadata = {
  title: 'Service Levels & Timelines',
  description:
    'The timelines AARVETHU works to for college review, support response, refunds and appeals.',
  alternates: { canonical: '/support-sla' },
};

export default function SupportSlaLayout({ children }: { children: React.ReactNode }) {
  return children;
}