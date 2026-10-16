import type { Metadata } from 'next';

export const metadata: Metadata = {
  title: { absolute: 'Application Fees & Refund Policy | AARVETHU' },
  description: 'Read AARVETHU’s published refund policy for platform payments and college fees, including eligibility, requests and applicable timelines.',
  alternates: { canonical: '/refund-policy' },
  openGraph: {
    type: 'website',
    title: 'Application Fees & Refund Policy | AARVETHU',
    description: 'Read AARVETHU’s published refund policy for platform payments and college fees, including eligibility, requests and applicable timelines.',
    url: '/refund-policy',
  },
  twitter: { card: 'summary_large_image' },
};

export default function RefundPolicyLayout({ children }: { children: React.ReactNode }) {
  return children;
}
