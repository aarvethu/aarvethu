import type { Metadata } from 'next';

export const metadata: Metadata = {
  title: { absolute: 'Student Membership and Partner Plans | AARVETHU' },
  description: 'Verified students get AARVETHU membership free: admission record, learning hub, career hub, benefits and certificates. See partner plans and rates.',
  alternates: { canonical: '/membership' },
  openGraph: {
    type: 'website',
    title: 'Student Membership and Partner Plans | AARVETHU',
    description: 'Verified students get AARVETHU membership free. See partner plans and rates.',
    url: '/membership',
  },
  twitter: { card: 'summary_large_image' },
};

export default function MembershipLayout({ children }: { children: React.ReactNode }) {
  return children;
}
