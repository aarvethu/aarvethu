// use-inline-email-otp.ts — drives the proof-only inline OTP verification used by
// the EmailOtpField (user-directed 2026-10-13).
//
// Single mutation path (§3.5): the component calls this hook, which uses
// TanStack Query mutations → api() → the Vercel /api/auth/email/verify/* routes.
// The hook owns the state machine (idle → code-sent → verified), the resend
// cooldown, the OTP input, and the short-lived verificationToken the parent form
// presents on submit. It never mints a session — that is the login flow's job.
'use client';
import { useCallback, useEffect, useState } from 'react';
import { useMutation } from '@tanstack/react-query';
import { api, ApiTransportError, RateLimitError } from '@/lib/api-client';
import { deviceHashHeaders } from '@/lib/device-hash';
import type { VerifyPurpose } from '@/lib/otp/purposes';

// The OTP length is server-owned (OTP_LENGTH); NEXT_PUBLIC_OTP_LENGTH mirrors it.
export const INLINE_OTP_LENGTH = Math.min(
  8,
  Math.max(4, Number(process.env.NEXT_PUBLIC_OTP_LENGTH) || 6),
);

const RESEND_COOLDOWN_SECONDS = 60;

export type InlineOtpStatus = 'idle' | 'code-sent' | 'verified';

export interface UseInlineEmailOtp {
  status: InlineOtpStatus;
  error: string;
  clearError: () => void;
  otp: string;
  setOtp: (value: string) => void;
  resendIn: number;
  verified: boolean;
  verificationToken: string | null;
  busy: boolean;
  request: () => void;
  verify: () => void;
  reset: () => void;
}

function errorMessage(error: unknown, fallback: string): string {
  if (error instanceof ApiTransportError) {
    return error.kind === 'timeout'
      ? 'The service took too long to respond. Please try again.'
      : 'The service is unavailable. Check your connection and try again.';
  }
  if (error instanceof RateLimitError) {
    const seconds = Math.ceil((error.retryAfterMs || 0) / 1000);
    return seconds > 0
      ? `Too many requests — please wait ~${seconds}s and try again.`
      : 'Too many requests — please wait a moment and try again.';
  }
  const msg = (error as { body?: { error?: string } })?.body?.error;
  if (msg === 'invalid OTP') return 'That code is incorrect. Check the digits and try again.';
  if (msg === 'this code has expired — request a new one') return msg;
  if (msg === 'too many incorrect attempts — request a new code') return msg;
  if (msg === 'no code was requested for this email') return 'Request a code first.';
  // A masked 5xx names nothing; the machine code (SMTP_AUTH_FAILED,
  // SMS not configured …) is what tells an operator which hop failed
  // (user-directed 2026-12-08).
  const code = (error as { body?: { code?: string } })?.body?.code;
  const base = msg || fallback;
  return code && !base.includes(code) ? `${base} (${code})` : base;
}

export function useInlineEmailOtp({
  email,
  purpose,
  onVerified,
}: {
  email: string;
  purpose: VerifyPurpose;
  onVerified?: (token: string) => void;
}): UseInlineEmailOtp {
  const [status, setStatus] = useState<InlineOtpStatus>('idle');
  const [error, setError] = useState('');
  const [otp, setOtp] = useState('');
  const [resendIn, setResendIn] = useState(0);
  const [verificationToken, setVerificationToken] = useState<string | null>(null);

  useEffect(() => {
    if (resendIn <= 0) return;
    const timer = setTimeout(() => setResendIn((s) => s - 1), 1000);
    return () => clearTimeout(timer);
  }, [resendIn]);

  const requestMutation = useMutation({
    mutationFn: async () =>
      api<{ status: string }>('/auth/email/verify/request', {
        method: 'POST',
        body: JSON.stringify({ email: email.trim(), purpose }),
        headers: await deviceHashHeaders(),
      }),
  });

  const confirmMutation = useMutation({
    mutationFn: async () =>
      api<{ verified: boolean; verificationToken: string }>('/auth/email/verify/confirm', {
        method: 'POST',
        body: JSON.stringify({ email: email.trim(), purpose, otp }),
        headers: await deviceHashHeaders(),
      }),
  });

  const request = useCallback(() => {
    setError('');
    requestMutation.mutate(undefined, {
      onSuccess: () => {
        setStatus('code-sent');
        setResendIn(RESEND_COOLDOWN_SECONDS);
      },
      onError: (e) => setError(errorMessage(e, 'Could not send the code. Please try again.')),
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [email, purpose]);

  const verify = useCallback(() => {
    setError('');
    confirmMutation.mutate(undefined, {
      onSuccess: (res) => {
        setVerificationToken(res.verificationToken);
        setStatus('verified');
        onVerified?.(res.verificationToken);
      },
      onError: (e) => {
        setError(errorMessage(e, 'Verification failed. Please try again.'));
        setOtp('');
      },
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [email, purpose, otp, onVerified]);

  const reset = useCallback(() => {
    setStatus('idle');
    setError('');
    setOtp('');
    setResendIn(0);
    setVerificationToken(null);
  }, []);

  return {
    status,
    error,
    clearError: () => setError(''),
    otp,
    setOtp,
    resendIn,
    verified: status === 'verified',
    verificationToken,
    busy: requestMutation.isPending || confirmMutation.isPending,
    request,
    verify,
    reset,
  };
}