// friendly-error.tsx — the one reusable pleasant-failure primitive (§1).
//
// Used by React route/root error boundaries and anywhere a hard failure needs
// a calm, actionable surface instead of a raw server message or a blank page:
// a title, a short description, an optional public reference code, a Retry
// action and a support link.
'use client';
import React from 'react';
import { Btn, Card } from '@/components/ui';
import { C, T } from '@/lib/tokens';

export interface FriendlyErrorProps {
  title?: string;
  description?: string;
  /** Public incident reference shown to the user (ERR-XXXXXXXX). */
  reference?: string;
  onRetry?: () => void;
  retryLabel?: string;
  supportHref?: string;
}

export const FriendlyError: React.FC<FriendlyErrorProps> = ({
  title = 'Something went wrong',
  description = 'We hit an unexpected problem. You can try again, or contact support with the reference below.',
  reference,
  onRetry,
  retryLabel = 'Try again',
  supportHref = '/support',
}) => (
  <div className="flex min-h-[60vh] items-center justify-center p-4">
    <Card className="w-full max-w-md p-8 text-center">
      <div
        className="mx-auto mb-4 flex h-16 w-16 items-center justify-center rounded-2xl text-2xl"
        style={{ background: `${C.danger}14`, color: C.danger }}
        aria-hidden
      >
        !
      </div>
      <p className="text-lg font-bold" style={{ color: T.ink }}>{title}</p>
      <p className="mx-auto mt-1.5 text-sm" style={{ color: C.body }}>{description}</p>
      {reference && (
        <p className="mt-4 text-xs" style={{ color: C.faint }}>
          Reference:{' '}
          <span className="font-mono font-semibold" style={{ color: T.ink }}>{reference}</span>
        </p>
      )}
      <div className="mt-6 flex items-center justify-center gap-2">
        <a href={supportHref} className="text-sm font-semibold underline" style={{ color: T.trust }}>
          Contact support
        </a>
        {onRetry && <Btn onClick={onRetry}>{retryLabel}</Btn>}
      </div>
    </Card>
  </div>
);
