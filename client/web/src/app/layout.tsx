 import type { Metadata } from 'next';
 import type { Viewport } from 'next';
 import { Inter, Bricolage_Grotesque } from 'next/font/google';
 import { QueryProvider } from '@/lib/query-provider';
import { AuthProvider } from '@/lib/auth-context';
import { ToastProvider } from '@/lib/toast-context';
import { RealtimeBridge } from '@/lib/realtime-bridge';
import { IncidentBridge } from '@/lib/incident-bridge';
import { AppShell } from '@/components/app-shell';
 import '@/styles/globals.css';
import { siteUrl } from '@/lib/site-url';
import { T } from '@/lib/tokens';

// Platform-wide neo-grotesque (user-directed deviation 2026-09-24, supersedes
// AGENTS §3.3 "system-ui, no Inter"). next/font self-hosts at build time — no
// CDN, zero layout shift.
const inter = Inter({
  subsets: ['latin'],
  display: 'swap',
  variable: '--font-sans',
});

// Editorial display face for public headings (user-directed editorial redesign
// 2026-10-15). Self-hosted through next/font like Inter — no CDN link, no CLS.
const bricolage = Bricolage_Grotesque({
  subsets: ['latin'],
  display: 'swap',
  variable: '--font-display',
});

const organizationSchema = {
  '@context': 'https://schema.org',
  '@type': 'Organization',
  name: 'AARVETHU',
  url: siteUrl.toString(),
  description: 'A trusted college admissions platform for discovering, comparing, verifying and applying to colleges across India.',
};
 
 export const metadata: Metadata = {
   metadataBase: siteUrl,
   title: {
     default: 'AARVETHU | Trusted College Admissions Platform',
     template: '%s | AARVETHU',
   },
   description: 'Discover, compare, verify and apply to colleges across India — all in one trusted platform.',
   applicationName: 'AARVETHU',
   keywords: ['college admissions India', 'college courses and fees', 'verified colleges', 'college applications'],
   openGraph: {
     type: 'website',
     siteName: 'AARVETHU',
     title: 'AARVETHU | Trusted College Admissions Platform',
     description: 'Discover, compare, verify and apply to colleges across India — all in one trusted platform.',
     locale: 'en_IN',
   },
   twitter: { card: 'summary_large_image' },
 };
 
 export const viewport: Viewport = {
   width: 'device-width',
   initialScale: 1,
   viewportFit: 'cover',
   themeColor: T.midnight,
 };
 
 export default function RootLayout({ children }: { children: React.ReactNode }) {
   return (
     <html lang="en" className={`${inter.variable} ${bricolage.variable}`}>
       <body className={inter.className}>
          <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(organizationSchema).replace(/</g, '\\u003c') }} />
          <QueryProvider>
            <AuthProvider>
              <RealtimeBridge />
              <IncidentBridge />
              <ToastProvider>
                <AppShell>{children}</AppShell>
              </ToastProvider>
            </AuthProvider>
          </QueryProvider>
       </body>
     </html>
   );
 }
