// LandingAskAGuide — the anonymous "Ask a Guide" capture control (user-directed,
// 2026-10-04).
//
// This is the ONLY client child of the otherwise stats-free LandingConfusionBand
// (§6.1ao). It holds the Btn + Modal + form so the band stays server-rendered
// and ISR-safe: no new landing fetch (§3.9), no route, table, or migration on
// the client. The form posts to POST /api/landing/guide-request (unauthenticated,
// strict/IP rate limited, 4KB body cap, CSRF-exempt) and only ever echoes
// {request_id, created} — never PII.
//
// Color: the solid CTA is the action token via Btn's default tone (§3.8a).
// On success the visitor is invited to create an account at /login; the mobile
// is deliberately NOT put in the URL (binding happens silently server-side —
// announcing a pending request before OTP would leak enquiry existence, §3.4).
//
// See docs/client-web-architecture.md §6.1ao / §6.1ap.
'use client';
import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { Btn, Field, Modal, TInput } from '@/components/ui';
import { StudentInlineError } from '@/components/ui/student-feedback';
import { useLandingGuideRequest } from '@/hooks/use-landing-guide-request';

const MOBILE_RE = /^[6-9]\d{9}$/;
const EMAIL_RE = /^[^@]+@[^@]+\.[^@]+$/;

export function LandingAskAGuide() {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [name, setName] = useState('');
  const [mobile, setMobile] = useState('');
  const [email, setEmail] = useState('');
  const [message, setMessage] = useState('');
  const [website, setWebsite] = useState(''); // honeypot — stays empty for humans
  const [localError, setLocalError] = useState('');
  const [done, setDone] = useState(false);
  const request = useLandingGuideRequest();

  const close = () => {
    setOpen(false);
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
    if (!EMAIL_RE.test(email.trim())) {
      setLocalError('Enter a valid email address.');
      return;
    }
    request.mutate(
      { name, mobile, email, message, website },
      {
        onSuccess: () => setDone(true),
        onError: (e) => setLocalError(e.message || 'Something went wrong. Please try again.'),
      },
    );
  };

  return (
    <>
      <Btn size="lg" className="mt-6" onClick={() => setOpen(true)}>
        Ask a Guide
      </Btn>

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
            <Field label="Email" required>
              <TInput
                type="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                autoComplete="email"
              />
            </Field>
            <Field label="What do you need help with?">
              <textarea
                value={message}
                onChange={(e) => setMessage(e.target.value)}
                maxLength={1000}
                rows={3}
                placeholder="Optional — tell us what you're unsure about."
                className="aur-input w-full rounded-xl px-3 py-2.5 text-sm outline-none"
              />
            </Field>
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
            <Btn full onClick={submit} disabled={request.isPending}>
              {request.isPending ? 'Sending…' : 'Send request'}
            </Btn>
            <p className="text-[11px] leading-relaxed text-lumina-muted-foreground">
              We use your details only to connect you with a consultant. No spam.
            </p>
          </div>
        )}
      </Modal>
    </>
  );
}
