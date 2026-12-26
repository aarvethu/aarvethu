'use client';
// /verify — public certificate authenticity check (v4 §28, sandbox).
//
// The lookup reads sample records from partner-catalogue.ts until the
// verification service exposes a public endpoint. The page shows a revoked
// result distinctly so a check never reads as approved by mistake.

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { EdButton, EdContainer, EdHeading } from '@/components/editorial/kit';
import { I } from '@/components/ui/icons';
import { useCertificateLookup } from '@/features/partners/use-catalogue';
import { isCertificateCode } from '@/lib/partner-catalogue';
import { CAMPUS_MODULES, isCampusModuleEnabled } from '@/lib/campus-modules';
import { useModuleFlags } from '@/lib/use-module-flags';
import { useAuth } from '@/lib/auth-context';

export default function VerifyPage() {
  const router = useRouter();
  const { user } = useAuth();
  const { data: moduleFlags } = useModuleFlags(Boolean(user));
  const learningModule = CAMPUS_MODULES.find((m) => m.key === 'learning_hub');
  const verifyEnabled = !!learningModule && isCampusModuleEnabled(learningModule, moduleFlags);
  const { result, checking, check, reset } = useCertificateLookup();
  const [code, setCode] = useState('');
  const [formatError, setFormatError] = useState('');

  const submit = (event: React.FormEvent) => {
    event.preventDefault();
    const value = code.trim().toUpperCase();
    if (!isCertificateCode(value)) {
      setFormatError('Use the format ARV-CERT-YYYY-NNNNNN.');
      reset();
      return;
    }
    setFormatError('');
    setCode(value);
    check(value);
  };

  const sample = (value: string) => {
    setCode(value);
    setFormatError('');
    check(value);
  };

  if (!verifyEnabled) {
    return (
      <>
        <EdHeading
          label="Certificate check"
          title="Certificate verification is not open yet."
          lead="Certificate verification arrives with the learning hub."
        >
          <EdButton variant="secondary" onClick={() => router.push('/contact')}>
            Contact support
          </EdButton>
        </EdHeading>
        <section className="py-10 md:py-14">
          <EdContainer>
            <p className="text-sm text-ed-body">
              Check back soon. Until then, contact the issuing partner for certificate confirmations.
            </p>
          </EdContainer>
        </section>
      </>
    );
  }

  return (
    <>
      <EdHeading
        label="Certificate check"
        title="Verify an AARVETHU certificate."
        lead="Enter the code printed on the certificate."
      />

      <section className="py-10 md:py-14">
        <EdContainer className="mx-auto max-w-3xl">
          <form
            onSubmit={submit}
            noValidate
            className="rounded-2xl border border-ed-line bg-ed-paper p-5 md:p-6"
          >
            <label htmlFor="cert-code" className="block text-sm font-medium text-ed-ink">
              Certificate code
            </label>
            <div className="mt-2 flex flex-col gap-3 sm:flex-row">
              <input
                id="cert-code"
                value={code}
                onChange={(event) => {
                  setCode(event.target.value.toUpperCase());
                  if (formatError) setFormatError('');
                }}
                placeholder="ARV-CERT-2026-000118"
                autoComplete="off"
                spellCheck={false}
                aria-invalid={!!formatError}
                aria-describedby={formatError ? 'cert-error' : 'cert-hint'}
                className="h-12 w-full rounded-xl border border-ed-line bg-ed-paper px-4 font-mono text-sm uppercase tracking-wide text-ed-ink placeholder:text-ed-muted focus-visible:border-ed-blue focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ed-blue"
              />
              <EdButton type="submit" className="h-12 shrink-0 px-6" disabled={checking}>
                {checking ? 'Checking…' : 'Check'}
              </EdButton>
            </div>
            {formatError && (
              <p id="cert-error" className="mt-2 text-xs text-red-600">
                {formatError}
              </p>
            )}
            <p id="cert-hint" className="mt-3 text-xs text-ed-muted">
              The check confirms issue details only. Holder contact details are never shown.
            </p>
          </form>

          <div className="mt-6" aria-live="polite">
            {checking && (
              <div className="rounded-2xl border border-ed-line bg-ed-paper p-6">
                <div className="h-4 w-32 animate-pulse rounded bg-ed-sand" />
                <div className="mt-4 h-7 w-2/3 animate-pulse rounded bg-ed-sand" />
                <div className="mt-6 space-y-3">
                  <div className="h-3 w-full animate-pulse rounded bg-ed-sand" />
                  <div className="h-3 w-4/5 animate-pulse rounded bg-ed-sand" />
                </div>
              </div>
            )}

            {!checking && result?.state === 'found' && result.record.status === 'verified' && (
              <div className="overflow-hidden rounded-2xl border border-ed-line bg-ed-paper">
                <div className="flex items-center gap-3 bg-ed-mint px-6 py-4 text-ed-mint-ink">
                  <I.CheckCircle size={26} />
                  <div>
                    <p className="text-sm font-bold uppercase tracking-wide">Verified</p>
                    <p className="text-xs">Issued and valid</p>
                  </div>
                </div>
                <dl className="grid gap-x-6 gap-y-4 p-6 sm:grid-cols-2">
                  {[
                    ['Certificate', result.record.code],
                    ['Kind', result.record.kind],
                    ['Holder', result.record.holder],
                    ['Issuer', result.record.issuer],
                    ['Programme', result.record.programme],
                    ['Issued on', result.record.issuedOn],
                    ['Valid till', result.record.validTill],
                  ].map(([label, value]) => (
                    <div key={label}>
                      <dt className="text-xs uppercase tracking-wide text-ed-muted">{label}</dt>
                      <dd className="mt-0.5 text-sm font-medium text-ed-ink">{value}</dd>
                    </div>
                  ))}
                </dl>
                <div className="border-t border-ed-line bg-ed-cream px-6 py-4">
                  <p className="text-xs text-ed-muted">
                    Holder name is shortened for privacy. Contact the issuer for the full record.
                  </p>
                </div>
              </div>
            )}

            {!checking && result?.state === 'found' && result.record.status === 'revoked' && (
              <div className="overflow-hidden rounded-2xl border border-ed-line bg-ed-paper">
                <div className="flex items-center gap-3 bg-ed-peach px-6 py-4 text-ed-ink">
                  <I.Alert size={26} className="text-ed-orange-deep" />
                  <div>
                    <p className="text-sm font-bold uppercase tracking-wide">Revoked</p>
                    <p className="text-xs">This certificate is no longer valid</p>
                  </div>
                </div>
                <dl className="grid gap-x-6 gap-y-4 p-6 sm:grid-cols-2">
                  {[
                    ['Certificate', result.record.code],
                    ['Holder', result.record.holder],
                    ['Issuer', result.record.issuer],
                    ['Programme', result.record.programme],
                    ['Issued on', result.record.issuedOn],
                  ].map(([label, value]) => (
                    <div key={label}>
                      <dt className="text-xs uppercase tracking-wide text-ed-muted">{label}</dt>
                      <dd className="mt-0.5 text-sm font-medium text-ed-ink">{value}</dd>
                    </div>
                  ))}
                </dl>
                <div className="border-t border-ed-line bg-ed-cream px-6 py-4">
                  <p className="text-xs text-ed-muted">
                    Revocations follow duplicate, fraud or mapping corrections. Ask the issuer to
                    reissue.
                  </p>
                </div>
              </div>
            )}

            {!checking && result?.state === 'missing' && (
              <div className="rounded-2xl border border-ed-line bg-ed-paper p-6 text-center">
                <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-full bg-ed-butter text-ed-ink">
                  <I.Search size={26} />
                </div>
                <p className="mt-4 font-bold text-ed-ink">No certificate found</p>
                <p className="mx-auto mt-1 max-w-sm text-sm text-ed-body">
                  Check the code for typos. If it still fails, contact the issuer that printed it.
                </p>
                <EdButton variant="secondary" className="mt-5" onClick={() => router.push('/contact')}>
                  Contact support
                </EdButton>
              </div>
            )}
          </div>


        </EdContainer>
      </section>
    </>
  );
}
