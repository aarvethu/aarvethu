// incident-bridge.tsx — global browser failure capture (client-web-architecture
// §6.1ag). Mounted once in app/layout.tsx, it catches what React error
// boundaries cannot: async/unhandled promise rejections and resource/chunk
// load errors. Module-level listeners are installed once (Strict Mode safe).
'use client';
import { useEffect } from 'react';
import { reportIncident } from '@/lib/incident';

let installed = false;

function install(): void {
  if (typeof window === 'undefined' || installed) return;
  installed = true;

  window.addEventListener('error', (event) => {
    // Resource load errors (img/script) fire here with a target but no message.
    const target = event.target as HTMLElement | null;
    const isResource = target && target !== (window as unknown as HTMLElement) && 'tagName' in target;
    reportIncident({
      message: event.message || (isResource ? `Failed to load ${target?.tagName}` : 'Window error'),
      stack: event.error?.stack,
      errorType: isResource ? 'resource_load' : 'window_error',
      severity: 'error',
      component: 'window.onerror',
    });
  });

  window.addEventListener('unhandledrejection', (event) => {
    const reason = event.reason;
    const message =
      reason instanceof Error
        ? reason.message
        : typeof reason === 'string'
          ? reason
          : 'Unhandled promise rejection';
    reportIncident({
      message,
      stack: reason instanceof Error ? reason.stack : undefined,
      errorType: 'unhandled_rejection',
      severity: 'error',
      component: 'window.unhandledrejection',
    });
  });
}

export function IncidentBridge() {
  useEffect(() => {
    install();
  }, []);
  return null;
}
