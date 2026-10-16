import type { Metadata } from 'next';

export const metadata: Metadata = {
  title: { absolute: 'Verify Your Mobile Number | AARVETHU' },
  description: 'Verify your mobile number to complete your AARVETHU account setup.',
  robots: { index: false, follow: true },
  alternates: { canonical: '/verify-mobile' },
  openGraph: {
    type: 'website',
    title: 'Verify Your Mobile Number | AARVETHU',
    description: 'Verify your mobile number to complete your AARVETHU account setup.',
    url: '/verify-mobile',
  },
  twitter: { card: 'summary_large_image' },
};

export default function VerifyMobileLayout({ children }: { children: React.ReactNode }) {
  return children;
}
