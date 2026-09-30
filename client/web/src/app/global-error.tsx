// app/global-error.tsx — root error boundary (client-web-architecture §6.1ag).
// Replaces the root layout when it crashes, so it must render its own
// <html>/<body> and must not rely on any provider (ToastProvider, QueryProvider).
'use client';
import { useEffect } from 'react';
import { reportIncident } from '@/lib/incident';

export default function GlobalError({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  useEffect(() => {
    reportIncident({
      message: error.message || 'Unhandled root error',
      stack: error.stack,
      errorType: 'react_global_boundary',
      severity: 'critical',
      component: 'app/global-error',
      build: error.digest,
    });
  }, [error]);

  return (
    <html lang="en">
      <body style={{ fontFamily: 'system-ui, sans-serif', background: '#F7F9FC', margin: 0 }}>
        <div
          style={{
            minHeight: '60vh',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            padding: '1rem',
          }}
        >
          <div
            style={{
              maxWidth: '28rem',
              width: '100%',
              background: '#fff',
              borderRadius: 24,
              padding: '2rem',
              textAlign: 'center',
              boxShadow: '0 4px 24px rgba(3,32,63,0.08)',
            }}
          >
            <p style={{ fontWeight: 700, fontSize: 18, color: '#062B52', margin: 0 }}>
              Something went wrong
            </p>
            <p style={{ fontSize: 14, color: '#475569', marginTop: 6 }}>
              We logged it automatically. Please reload the page.
            </p>
            <button
              onClick={reset}
              style={{
                marginTop: 20,
                background: '#0052CC',
                color: '#fff',
                border: 'none',
                borderRadius: 12,
                padding: '10px 18px',
                fontWeight: 600,
                cursor: 'pointer',
              }}
            >
              Reload
            </button>
          </div>
        </div>
      </body>
    </html>
  );
}
