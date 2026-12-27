// ask-a-guide-dialog.tsx — the ONE controlled "Ask a Guide" capture dialog.
//
// Extracted from components/landing-ask-a-guide.tsx (user-directed, 2026-10-11)
// so any page can open the same popup from any number of CTA buttons without
// duplicating the form, the honeypot, or the mutation. The dialog owns no
// trigger: the parent controls `open`, this component owns everything inside
// the Modal (fields, validation, useLandingGuideRequest mutation, success
// panel). LandingAskAGuide keeps its exact §6.1ap public contract (own Btn +
// internal state) by composing this dialog — zero landing behavior change.
//
// Wire: POST /api/landing/guide-request (unauthenticated, strict/IP rate
// limited, 4KB body cap, CSRF-exempt; see docs/server-architecture.md §5.22).
// Only {request_id, created} ever comes back — never PII. `created:false` is a
// normal idempotent outcome (an open request already exists), not an error.
//
// Color: the submit CTA is the action token via Btn's default tone (§3.8a).
// On success the visitor is invited to create an account at /login; the mobile
// is deliberately NOT put in the URL (binding happens silently server-side —
// announcing a pending request before OTP would leak enquiry existence, §3.4).
//
// See docs/client-web-architecture.md §6.1ap / §6.1aw.
'use client';
import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { Btn, Field, Modal, TInput } from '@/components/ui';
import { StudentInlineError } from '@/components/ui/student-feedback';
import { EmailOtpField } from '@/components/email-otp-field';
import { useLandingGuideRequest } from '@/hooks/use-landing-guide-request';

const MOBILE_RE = /^[6-9]\d{9}$/;

export function AskAGuideDialog({
  open,
  onClose,
}: {
  open: boolean;
  onClose: () => void;
}) {
  const router = useRouter();
  const [name, setName] = useState('');
  const [mobile, setMobile] = useState('');
  const [email, setEmail] = useState('');
  const [emailToken, setEmailToken] = useState<string | null>(null);
  const [message, setMessage] = useState('');
  const [website, setWebsite] = useState(''); // honeypot — stays empty for humans
  const [localError, setLocalError] = useState('');
  const [done, setDone] = useState(false);
  const request = useLandingGuideRequest();

  const close = () => {
    onClose();
    setLocalError('');
    setDone(false);
  };

  const submit = () => {
    setLocalError('');
    if (!name.trim()) {
      setLocalError('Please tell us your name.');
      return;
    }
    if (!MOBILE_RE.test(mobile.trim())) {
      setLocalError('Enter a valid 10-digit mobile number.');
      return;
    }
    if (!emailToken) {
      setLocalError('Please verify your email before sending.');
      return;
    }
    request.mutate(
      { name, mobile, email, message, website, emailVerificationToken: emailToken || undefined },
      {
        onSuccess: () => setDone(true),
        onError: (e) => setLocalError(e.message || 'Something went wrong. Please try again.'),
      },
    );
  };

  return (
    <Modal open={open} onClose={close} title="Ask a Guide">
      {done ? (
        <div className="space-y-4">
          <p className="text-sm leading-relaxed text-lumina-muted-foreground">
            Thanks — a verified consultant will reach out to you shortly. Create your free
            account to track your request and grant access when you are ready.
          </p>
          <div className="flex flex-wrap gap-2">
            <Btn onClick={() => router.push('/login')}>Create account</Btn>
            <Btn variant="outline" onClick={close}>
              Close
            </Btn>
          </div>
        </div>
      ) : (
        <div className="space-y-4">
          {localError && <StudentInlineError>{localError}</StudentInlineError>}
          <Field label="Your name" required>
            <TInput
              value={name}
              onChange={(e) => setName(e.target.value)}
              maxLength={120}
              autoComplete="name"
            />
          </Field>
          <Field label="Mobile number" required>
            <TInput
              value={mobile}
              onChange={(e) => setMobile(e.target.value.replace(/\D/g, '').slice(0, 10))}
              inputMode="numeric"
              maxLength={10}
              autoComplete="tel"
            />
          </Field>
          <EmailOtpField
            label="Email"
            value={email}
            onChange={setEmail}
            purpose="verify:landing"
            onVerified={setEmailToken}
            hint="Verify to get the callback"
          />

          {/* Honeypot: hidden from humans, tempting to bots. Any value => server no-op. */}
          <input
            type="text"
            tabIndex={-1}
            autoComplete="off"
            aria-hidden="true"
            value={website}
            onChange={(e) => setWebsite(e.target.value)}
            className="hidden"
          />
          <Btn full onClick={submit} disabled={request.isPending || !emailToken}>
            {request.isPending ? 'Sending…' : 'Send request'}
          </Btn>
          <p className="text-[11px] leading-relaxed text-lumina-muted-foreground">
            We use your details only to connect you with a Student Expert. No spam.
          </p>
        </div>
      )}
    </Modal>
  );
}