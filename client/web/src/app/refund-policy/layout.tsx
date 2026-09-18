import type { Metadata } from 'next';

export const metadata: Metadata = {
  title: 'Refund Policy',
  description: 'AARVETHU refund policy.',
  alternates: { canonical: '/refund-policy' },
};

export default function RefundPolicyLayout({ children }: { children: React.ReactNode }) {
  return children;
}
