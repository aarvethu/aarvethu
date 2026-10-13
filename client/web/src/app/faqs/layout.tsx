import type { Metadata } from 'next';

export const metadata: Metadata = {
  title: 'FAQs',
  description:
    'Answers on AARVETHU accounts, college verification, applications, fees, credits, refunds and your data.',
  alternates: { canonical: '/faqs' },
};

export default function FaqsLayout({ children }: { children: React.ReactNode }) {
  return children;
}