// email-otp-field.tsx — the ONE reusable email + inline OTP field
// (user-directed 2026-10-13).
//
// Every form that must prove mailbox ownership composes this instead of
// copy-pasting an email input, an OTP input and a regex. It owns:
//   • onBlur shape validation with the shared rule (lib/email.ts) — error copy
//     "Please enter a valid email" rendered as the Lumina inline error;
//   • a collapsible OTP row (code input + Verify + resend countdown) that
//     appears once a code has been requested;
//   • the verified badge + email lock, resetting to unverified the moment the
//     address is edited (so nobody can verify a@ and submit b@);
//   • the short-lived verificationToken handed to the parent via onVerified.
//
// It is proof-only (see use-inline-email-otp + /api/auth/email/verify/*): it
// never mints a session. When requireOtp={false} it is a blur-validate-only
// email field (staff-typed addresses, the optional representative email).
'use client';
import { useEffect, useRef, useState } from 'react';
import { Field, TInput } from '@/components/ui';
import { I } from '@/components/ui/icons';
import { StudentBadge } from '@/components/ui/student-feedback';
import { emailError } from '@/lib/email';
import {
  isInstitutionalEmail,
  INSTITUTIONAL_EMAIL_SHORT_MESSAGE,
} from '@/lib/college-email';
import type { VerifyPurpose } from '@/lib/otp/purposes';
import { INLINE_OTP_LENGTH, useInlineEmailOtp } from '@/hooks/use-inline-email-otp';
import { C, T } from '@/lib/tokens';

export function EmailOtpField({
  label = 'Email',
  value,
  onChange,
  purpose,
  requireOtp = true,
  required,
  autoRequest = true,
  disabled = false,
  id,
  placeholder = 'you@example.com',
  autoComplete = 'email',
  hint,
  onVerified,
  compact = false,
  institutional = false,
  institutionalMessage = INSTITUTIONAL_EMAIL_SHORT_MESSAGE,
  className = '',
}: {
  label?: string;
  value: string;
  onChange: (value: string) => void;
  /** Required when requireOtp is true — the proof-only verification purpose. */
  purpose?: VerifyPurpose;
  requireOtp?: boolean;
  /** Forces the required (*) marker regardless of requireOtp (console cards). */
  required?: boolean;
  /** Auto-request a code on a valid blur (default) or wait for an explicit Send. */
  autoRequest?: boolean;
  disabled?: boolean;
  id?: string;
  placeholder?: string;
  autoComplete?: string;
  hint?: string;
  onVerified?: (token: string | null) => void;
  /** Denser layout for console cards (tighter OTP row, no helper sentence). */
  compact?: boolean;
  /**
   * When true, a well-shaped address on a free-mail provider (Gmail, Yahoo,
   * Outlook, Zoho, …) is a policy error: the inline message shows and the OTP
   * row never opens for it (user-directed 2026-10-16).
   */
  institutional?: boolean;
  /** Overrides the inline policy copy (e.g. the organisation variant). */
  institutionalMessage?: string;
  className?: string;
}) {
  const [touched, setTouched] = useState(false);
  const shapeError = touched ? emailError(value, requireOtp) : '';
  const shapeOk = !emailError(value, requireOtp);
  const policyError =
    touched && institutional && shapeOk && value.trim() !== '' && !isInstitutionalEmail(value)
      ? institutionalMessage
      : '';
  const displayError = shapeError || policyError;
  const valid = shapeOk && (!institutional || isInstitutionalEmail(value));

  const otp = useInlineEmailOtp({
    email: value,
    purpose: (purpose ?? 'verify:landing') as VerifyPurpose,
    onVerified: (token) => onVerified?.(token),
  });

  // Editing the address after verification invalidates the proof (and the OTP
  // row). The ref keeps the effect focused on value changes only.
  const resetRef = useRef(otp.reset);
  resetRef.current = otp.reset;
  const prev = useRef(value);
  useEffect(() => {
    if (prev.current !== value) {
      prev.current = value;
      resetRef.current();
      setTouched(false);
      onVerified?.(null);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [value]);

  const active = requireOtp && Boolean(purpose);

  const handleBlur = () => {
    setTouched(true);
    if (active && valid && otp.status === 'idle' && !otp.busy && autoRequest) {
      otp.request();
    }
  };

  return (
    <div className={className}>
      <Field label={label} required={required ?? active} error={undefined} info={hint}>
        <TInput
          id={id}
          type="email"
          value={value}
          onChange={(e) => onChange(e.target.value)}
          onBlur={handleBlur}
          disabled={disabled || otp.verified}
          placeholder={placeholder}
          autoComplete={autoComplete}
          aria-invalid={displayError ? true : undefined}
          className={
            otp.verified ? 'border-green-300 bg-green-50/40' : undefined
          }
        />
      </Field>

      {displayError && (
        <p className="mt-1 rounded-2xl border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-700 dark:border-red-900 dark:bg-red-950/50 dark:text-red-300">
          {displayError}
        </p>
      )}

      {active && !displayError && otp.verified && (
        <div className="mt-2 flex items-center gap-2">
          <StudentBadge variant="success">Verified ✓</StudentBadge>
          <span className="text-[11px]" style={{ color: C.body }}>
            This email is confirmed.
          </span>
          <button
            type="button"
            onClick={() => {
              resetRef.current();
              onVerified?.(null);
            }}
            className="text-[11px] font-medium underline-offset-2 hover:underline"
            style={{ color: T.trust }}
          >
            Change
          </button>
        </div>
      )}

      {active && !displayError && !otp.verified && otp.status !== 'idle' && (
        <div className={compact ? 'mt-1.5 space-y-1.5' : 'mt-2 space-y-2'}>
          <Field label="Verification code">
            <TInput
              value={otp.otp}
              onChange={(e) => otp.setOtp(e.target.value.replace(/\D/g, '').slice(0, INLINE_OTP_LENGTH))}
              placeholder={`Enter the ${INLINE_OTP_LENGTH}-digit code`}
              inputMode="numeric"
              autoComplete="one-time-code"
              disabled={otp.busy}
            />
          </Field>
          <div className="flex items-center justify-between gap-2">
            <button
              type="button"
              onClick={() => otp.request()}
              disabled={otp.busy || otp.resendIn > 0}
              className="text-[11px] font-medium disabled:opacity-60"
              style={{ color: T.trust }}
            >
              {otp.resendIn > 0 ? `Resend code in ${otp.resendIn}s` : 'Resend code'}
            </button>
            <button
              type="button"
              onClick={() => otp.verify()}
              disabled={otp.busy || otp.otp.length !== INLINE_OTP_LENGTH}
              className="inline-flex min-h-[36px] items-center gap-1 rounded-xl px-4 text-sm font-semibold text-white disabled:opacity-40"
              style={{ background: T.action }}
            >
              <I.Check size={14} />
              {otp.busy ? 'Verifying…' : 'Verify email'}
            </button>
          </div>
          {!compact && (
            <p className="text-[11px] leading-relaxed" style={{ color: C.body }}>
              If this mailbox accepts mail, we&apos;ve sent a code. It expires in 10 minutes.
            </p>
          )}
        </div>
      )}

      {active && !displayError && otp.status === 'idle' && !autoRequest && (
        <button
          type="button"
          onClick={() => otp.request()}
          disabled={otp.busy || !valid}
          className="mt-2 text-[11px] font-semibold disabled:opacity-60"
          style={{ color: T.trust }}
        >
          {otp.busy ? 'Sending code…' : 'Send verification code'}
        </button>
      )}

      {otp.error && (
        <p className="mt-1 rounded-2xl border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-700 dark:border-red-900 dark:bg-red-950/50 dark:text-red-300">
          {otp.error}
        </p>
      )}
    </div>
  );
}