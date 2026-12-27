'use client';
// /partner/activate — approved setup invitation redemption
// (flow PUB-REQ-ACTIVATE). The invitation token is single-use; the approved
// email and role must match it.
import { Suspense, useState } from 'react';
import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import { EdContainer, EdPage, Eyebrow } from '@/components/editorial/kit';
import { Btn, Field, SearchSelect, TInput } from '@/components/ui';
import { EmailOtpField } from '@/components/email-otp-field';
import { StudentInlineError } from '@/components/ui/student-feedback';
import { usePartnerInviteRedeem } from '@/hooks/use-partner-applications';

const ROLE_OPTIONS = [
  { value: 'college', label: 'College Partner' },
  { value: 'guide', label: 'Student Guide' },
  { value: 'learning', label: 'Learning Partner' },
  { value: 'career', label: 'Career Partner' },
];

function ActivateBody() {
  const params = useSearchParams();
  const token = (params.get('token') ?? '').trim();
  const [email, setEmail] = useState('');
  const [role, setRole] = useState('');
  const [proof, setProof] = useState('');
  const [error, setError] = useState('');
  const [done, setDone] = useState<string | null>(null);
  const redeem = usePartnerInviteRedeem();

  const ready = token !== '' && email.trim() !== '' && role !== '' && proof !== '';

  const submit = () => {
    setError('');
    redeem.mutate(
      { token, email, role: role as 'guide' | 'college' | 'learning' | 'career', emailVerificationToken: proof },
      {
        onSuccess: (res) => setDone(res.message || 'Your partner setup invitation is activated.'),
        onError: (e) =>
          setError(e instanceof Error ? e.message : 'Could not activate the invitation.'),
      },
    );
  };

  return (
    <EdPage>
      <div className="public-content">
        <EdContainer className="py-8 lg:py-12">
          <Eyebrow>Partner with us</Eyebrow>
          <h1 className="mt-2 font-display text-3xl font-semibold text-ed-ink">
            Activate your invitation
          </h1>
          {token === '' ? (
            <div className="mt-4 max-w-[72ch] space-y-3">
              <p className="text-sm text-ed-ink-soft">
                This invitation link is incomplete. Open the link from our email, or reply to that
                email to ask for a replacement.
              </p>
              <Link href="/partner" className="inline-flex min-h-[40px] items-center text-sm font-semibold text-ed-ink underline">
                Back to Partner with us
              </Link>
            </div>
          ) : done ? (
            <div className="mt-4 max-w-[72ch] space-y-3" role="status">
              <p className="text-sm text-ed-ink">{done}</p>
              <Link href="/login" className="inline-flex min-h-[40px] items-center text-sm font-semibold text-ed-ink underline">
                Sign in to continue
              </Link>
            </div>
          ) : (
            <div className="mt-6 max-w-3xl space-y-4">
              <Field label="Approved role" required>
                <SearchSelect
                  options={ROLE_OPTIONS}
                  value={role}
                  onChange={setRole}
                  placeholder="Choose the role from your invitation…"
                />
              </Field>
              <Field label="Approved email" required>
                <TInput type="email" value={email} onChange={(e) => setEmail(e.target.value)} placeholder="you@example.com" />
              </Field>
              <Field label="Verify your email" required>
                <EmailOtpField
                  label="Approved email"
                  value={email}
                  onChange={(next) => {
                    setEmail(next);
                    setProof('');
                  }}
                  purpose="verify:partner-request"
                  onVerified={(t) => setProof(t ?? '')}
                  hint="We verify this matches the invitation"
                />
              </Field>
              {error ? <StudentInlineError>{error}</StudentInlineError> : null}
              <Btn tone="action" full onClick={submit} disabled={!ready || redeem.isPending}>
                {redeem.isPending ? 'Activating…' : 'Activate invitation'}
              </Btn>
            </div>
          )}
        </EdContainer>
      </div>
    </EdPage>
  );
}

export default function PartnerActivatePage() {
  return (
    <Suspense fallback={null}>
      <ActivateBody />
    </Suspense>
  );
}
