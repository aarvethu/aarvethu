// app/error.tsx — route-level error boundary (client-web-architecture §6.1ag).
// Reports the failure then renders the shared FriendlyError panel instead of
// Next's dev overlay / a blank page.
'use client';
import { useEffect } from 'react';
import { FriendlyError } from '@/components/ui/friendly-error';
import { reportIncident } from '@/lib/incident';

export default function RouteError({
  error,
  reset,
}: {
  error: Error & { digest?: string; incidentId?: string; requestId?: string };
  reset: () => void;
}) {
  useEffect(() => {
    reportIncident({
      message: error.message || 'Unhandled route error',
      stack: error.stack,
      errorType: 'react_route_boundary',
      severity: 'error',
      component: 'app/error',
      build: error.digest,
    });
  }, [error]);

  return (
    <FriendlyError
      title="This page hit a problem"
      description="We logged it automatically. You can try again, or contact support with the reference below."
      reference={error.incidentId}
      onRetry={reset}
    />
  );
}
