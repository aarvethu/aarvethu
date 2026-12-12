import type { Metadata } from 'next';
import { DeploymentNotice } from '@/components/deployment-notice';

export const metadata: Metadata = {
  title: { absolute: 'Log in | AARVETHU' },
  description: 'Log in to AARVETHU with Google (students) or an emailed one-time code (guide and college partner accounts).',
  robots: { index: false, follow: false },
  alternates: { canonical: '/login' },
  openGraph: {
    type: 'website',
    title: 'Log in | AARVETHU',
    description: 'Log in to AARVETHU with Google (students) or an emailed one-time code (guide and college partner accounts).',
    url: '/login',
  },
  twitter: { card: 'summary_large_image' },
};

export default function LoginLayout({ children }: { children: React.ReactNode }) {
  return (
    <>
      <DeploymentNotice />
      {children}
    </>
  );
}
