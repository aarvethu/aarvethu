// auth-modals.tsx — auth dialogs.
// RegisterModal: the new-student registration dialog. Ported from the reference
// (reference lines 692–709). Themed via tokens (navy/white per Phase 0 §0.10).
// Login moved to a dedicated /login page; RegisterModal was historically
// mounted by app/login/page.tsx but is unmounted from there per the single-
// surface /login rework (docs/client-web-architecture.md §6.1g) — the component
// is retained and trivially re-mountable.
// PartnerRegisterModal: the college-partner registration dialog, wrapping the
// shared PartnerRegistrationForm — opened from /login partner mode when the
// email probe reports an unregistered account.
'use client';
import React, { useState } from 'react';
import { useRouter } from 'next/navigation';
import { C, T } from '@/lib/tokens';
import { Modal, Btn, Field, TInput } from '@/components/ui';
import { useAuth } from '@/lib/auth-context';
import { PartnerRegistrationForm } from '@/components/partner-registration-form';

export function RegisterModal({
  open,
  onClose,
  onLogin,
}: {
  open: boolean;
  onClose: () => void;
  onLogin: () => void;
}) {
  const { register } = useAuth();
  const router = useRouter();
  // Dev-mock identity verification (server identity Register + OTP_DEV_CODE):
  // the mobile + OTP inputs are the student login identity. Active in ALL
  // environments, including production (user-directed deviation 2026-09-15 —
  // server OTP_MOCK_ENABLED defaults on; keep in sync). Aadhaar is removed.
  const showMobileOTP = true;
  const blank = {
    fullName: '',
    email: '',
    mobile: '',
    password: '',
    confirmPassword: '',
    dob: '',
    state: '',
    city: '',
    preferredCourse: '',
    otp: '',
    consent: false,
  };
  const [form, setForm] = useState(blank);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const set = (k: keyof typeof blank, v: string | boolean) =>
    setForm((f) => ({ ...f, [k]: v }));

  if (!open) return null;

  const submit = async () => {
    setError('');
    if (!form.fullName || !form.email) {
      setError('Name and email are required.');
      return;
    }
    if (!/^[6-9]\d{9}$/.test(form.mobile)) {
      setError('Enter a valid 10-digit Indian mobile number.');
      return;
    }
    if (form.password !== form.confirmPassword) {
      setError('Passwords do not match.');
      return;
    }
    if (!form.consent) {
      setError('Please agree to the terms to create an account.');
      return;
    }
    if (showMobileOTP) {
      if (!form.otp) {
        setError('Enter the OTP sent to your mobile.');
        return;
      }
    }
    setBusy(true);
    try {
      await register({
        email: form.email,
        password: form.password,
        mobile: form.mobile,
        name: form.fullName,
        dob: form.dob || undefined,
        state: form.state || undefined,
        city: form.city || undefined,
        preferredCourse: form.preferredCourse || undefined,
        otp: showMobileOTP ? form.otp : undefined,
        consent: form.consent,
      });
      onClose();
      router.push('/dashboard');
    } catch (e) {
      setError((e as { body?: { error?: string } })?.body?.error || 'Registration failed');
    } finally {
      setBusy(false);
    }
  };

  return (
    <Modal open onClose={onClose} title="Create your AARVETHU student account" wide>
      {error && (
        <p className="text-xs mb-3" style={{ color: C.danger }}>
          {error}
        </p>
      )}
      <div className="grid md:grid-cols-2 gap-3">
        <Field label="Full name">
          <TInput
            value={form.fullName}
            onChange={(e) => set('fullName', e.target.value)}
          />
        </Field>
        <Field label="Email">
          <TInput
            value={form.email}
            onChange={(e) => set('email', e.target.value)}
            type="email"
          />
        </Field>
        <Field label="Mobile number (India) *">
          <TInput
            value={form.mobile}
            onChange={(e) => set('mobile', e.target.value.replace(/\D/g, '').slice(0, 10))}
            placeholder="10-digit mobile"
          />
        </Field>
        <Field label="Date of birth">
          <TInput
            value={form.dob}
            onChange={(e) => set('dob', e.target.value)}
            type="date"
          />
        </Field>
        <Field label="Password">
          <TInput
            value={form.password}
            onChange={(e) => set('password', e.target.value)}
            type="password"
          />
        </Field>
        <Field label="Confirm password">
          <TInput
            value={form.confirmPassword}
            onChange={(e) => set('confirmPassword', e.target.value)}
            type="password"
          />
        </Field>
        <Field label="State">
          <TInput
            value={form.state}
            onChange={(e) => set('state', e.target.value)}
          />
        </Field>
        <Field label="City">
          <TInput value={form.city} onChange={(e) => set('city', e.target.value)} />
        </Field>
        <Field label="Preferred course">
          <TInput
            value={form.preferredCourse}
            onChange={(e) => set('preferredCourse', e.target.value)}
            placeholder="e.g. B.Tech CSE"
          />
        </Field>
        {showMobileOTP && (
          <Field label="OTP">
            <TInput
              value={form.otp}
              onChange={(e) => set('otp', e.target.value.replace(/\D/g, '').slice(0, 6))}
              placeholder="Demo OTP: 123456"
            />
            <p className="text-[11px] mt-1" style={{ color: C.body }}>
              Demo OTP: 123456
            </p>
          </Field>
        )}
      </div>
      <label className="flex items-start gap-2 text-xs mt-4" style={{ color: C.body }}>
        <input
          type="checkbox"
          checked={form.consent}
          onChange={(e) => set('consent', e.target.checked)}
        />
        <span>
          I agree to AARVETHU&apos;s{' '}
          <span
            role="link"
            tabIndex={0}
            onClick={(e) => {
              e.preventDefault();
              e.stopPropagation();
              router.push('/terms');
            }}
            className="underline cursor-pointer"
            style={{ color: T.trust }}
          >
            Terms &amp; Conditions
          </span>{' '}
          and{' '}
          <span
            role="link"
            tabIndex={0}
            onClick={(e) => {
              e.preventDefault();
              e.stopPropagation();
              router.push('/refund-policy');
            }}
            className="underline cursor-pointer"
            style={{ color: T.trust }}
          >
            Refund Policy
          </span>
          , and consent to process my academic information for college matching and
          applications.
        </span>
      </label>
      <div className="flex justify-end gap-2 mt-5">
        <Btn variant="ghost" onClick={() => onLogin()}>
          Back to login
        </Btn>
        <Btn onClick={submit} disabled={busy}>
          {busy ? 'Creating…' : 'Create account'}
        </Btn>
      </div>
    </Modal>
  );
}

// PartnerRegisterModal — the college-partner registration dialog, opened from
// the /login partner mode when the email-existence probe reports an
// unregistered account. It reuses the shared PartnerRegistrationForm (single
// mutation path §3.5), seeding its login email with the email typed on the
// login page and closing on success. Post-registration the form's register()
// sets the auth user; the login page's authed-bounce effect then redirects.
export function PartnerRegisterModal({
  open,
  onClose,
  initialEmail,
}: {
  open: boolean;
  onClose: () => void;
  initialEmail?: string;
}) {
  if (!open) return null;
  return (
    <Modal open onClose={onClose} title="Partner with AARVETHU" wide>
      <PartnerRegistrationForm
        submitLabel="Continue"
        initialLoginEmail={initialEmail}
        onSuccess={onClose}
      />
    </Modal>
  );
}
