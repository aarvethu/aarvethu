import type { Metadata } from 'next';

export const metadata: Metadata = {
  title: { absolute: 'College Admissions, Fees & Account FAQs | AARVETHU' },
  description: 'Find answers about AARVETHU college verification, applications, accounts, admission fees, credits, refunds and student data.',
  alternates: { canonical: '/faqs' },
  openGraph: {
    type: 'website',
    title: 'College Admissions, Fees & Account FAQs | AARVETHU',
    description: 'Find answers about AARVETHU college verification, applications, accounts, admission fees, credits, refunds and student data.',
    url: '/faqs',
  },
  twitter: { card: 'summary_large_image' },
};

export default function FaqsLayout({ children }: { children: React.ReactNode }) {
  return children;
}
