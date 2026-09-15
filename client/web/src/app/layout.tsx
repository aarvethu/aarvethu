import type { Metadata } from 'next';
import { QueryProvider } from '@/lib/query-provider';
import { AuthProvider } from '@/lib/auth-context';
import { ToastProvider } from '@/lib/toast-context';
import { RealtimeBridge } from '@/lib/realtime-bridge';
import { AppShell } from '@/components/app-shell';
import '@/styles/globals.css';
 
 export const metadata: Metadata = {
   title: 'AARVETHU — College Admissions Platform',
   description: 'Discover, compare, verify and apply to colleges across India — all in one trusted platform.',
 };
 
 export const viewport = {
   width: 'device-width',
   initialScale: 1,
   viewportFit: 'cover',
 };
 
 export default function RootLayout({ children }: { children: React.ReactNode }) {
   return (
     <html lang="en">
       <body>
          <QueryProvider>
            <AuthProvider>
              <RealtimeBridge />
              <ToastProvider>
                <AppShell>{children}</AppShell>
              </ToastProvider>
            </AuthProvider>
          </QueryProvider>
       </body>
     </html>
   );
 }
