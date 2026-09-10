// site-footer.tsx — minimal full-width footer rendered only on public routes
// (/, /about, /terms, /refund-policy, /partner). Never on console routes or
// /login (user-directed student-shell deviation #9).
'use client';
import { useRouter } from 'next/navigation';
import { T, C } from '@/lib/tokens';

export function SiteFooter() {
  const router = useRouter();
  return (
    <footer className="mt-12 border-t" style={{ background: T.surface, borderColor: T.border }}>
      <div className="max-w-6xl mx-auto px-4 sm:px-5 lg:px-6 py-10">
        <div className="flex flex-col md:flex-row md:items-start md:justify-between gap-8">
          <div className="max-w-xs">
            <div className="flex items-center gap-2">
              <div
                className="w-8 h-8 rounded-lg flex items-center justify-center"
                style={{ background: `linear-gradient(135deg, ${T.action}, ${T.growth})` }}
              >
                <span className="text-sm font-black" style={{ color: '#fff' }}>
                  A
                </span>
              </div>
              <span className="font-bold tracking-tight text-lg" style={{ color: T.ink }}>
                AARVETHU
              </span>
            </div>
            <p className="text-sm mt-3" style={{ color: C.body }}>
              One trusted platform for your entire college journey.
            </p>
          </div>
          <div className="flex flex-col gap-2.5">
            <button
              onClick={() => router.push('/about')}
              className="text-sm text-left hover:opacity-80"
              style={{ color: C.body }}
            >
              About
            </button>
            <button
              onClick={() => router.push('/terms')}
              className="text-sm text-left hover:opacity-80"
              style={{ color: C.body }}
            >
              Terms
            </button>
            <button
              onClick={() => router.push('/refund-policy')}
              className="text-sm text-left hover:opacity-80"
              style={{ color: C.body }}
            >
              Refund Policy
            </button>
            <button
              onClick={() => router.push('/partner')}
              className="text-sm text-left hover:opacity-80"
              style={{ color: C.body }}
            >
              Partner With Us
            </button>
          </div>
        </div>
        <p className="text-xs mt-8" style={{ color: C.faint }}>
          © {new Date().getFullYear()} AARVETHU. All rights reserved.
        </p>
      </div>
    </footer>
  );
}
