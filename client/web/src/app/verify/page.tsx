'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { EdButton, EdContainer, EdHeading } from '@/components/editorial/kit';
import { I } from '@/components/ui/icons';
import { api, apiErrorMessage } from '@/lib/api-client';
import { isLearningHubEnabled } from '@/lib/campus-modules';
import { useModuleFlags } from '@/lib/use-module-flags';

type Certificate = {
  valid: boolean;
  verification_ref: string;
  issuer: string;
  programme: string;
  batch: string;
  issued_on: string;
};

export default function VerifyPage() {
  const router = useRouter();
  const { data: moduleFlags, isLoading } = useModuleFlags(true);
  const verifyEnabled = isLearningHubEnabled(moduleFlags);
  const [code, setCode] = useState('');
  const [checking, setChecking] = useState(false);
  const [formatError, setFormatError] = useState('');
  const [notFound, setNotFound] = useState(false);
  const [error, setError] = useState('');
  const [record, setRecord] = useState<Certificate | null>(null);

  const submit = async (event: React.FormEvent) => {
    event.preventDefault();
    const value = code.trim().toUpperCase();
    if (!/^[A-Za-z0-9-]{8,64}$/.test(value)) {
      setFormatError('Enter the full certificate reference (letters, digits and hyphens).');
      return;
    }
    setFormatError('');
    setNotFound(false);
    setError('');
    setRecord(null);
    setChecking(true);
    try {
      const res = await api<Certificate>(`/verify/certificate/${encodeURIComponent(value)}`);
      setRecord(res);
    } catch (e) {
      const status = (e as { status?: number }).status;
      if (status === 404) setNotFound(true);
      else setError(apiErrorMessage(e, 'Could not check the certificate. Please try again.'));
    } finally {
      setChecking(false);
    }
  };

  if (isLoading) {
    return (
      <section className="py-10 md:py-14">
        <EdContainer>
          <p className="text-sm text-ed-body">Loading certificate check…</p>
        </EdContainer>
      </section>
    );
  }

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
        lead="Enter the reference printed on the certificate."
      />

      <section className="py-10 md:py-14">
        <EdContainer className="mx-auto max-w-3xl">
          <form onSubmit={submit} noValidate className="rounded-2xl border border-ed-line bg-ed-paper p-5 md:p-6">
            <label htmlFor="cert-code" className="block text-sm font-medium text-ed-ink">
              Certificate reference
            </label>
            <div className="mt-2 flex flex-col gap-3 sm:flex-row">
              <input
                id="cert-code"
                value={code}
                onChange={(event) => {
                  setCode(event.target.value.toUpperCase());
                  if (formatError) setFormatError('');
                }}
                placeholder="ARV-CERT-XXXXXXXX"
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
              </div>
            )}

            {!checking && error && (
              <div className="rounded-2xl border border-red-200 bg-red-50 p-6 text-sm text-red-700">{error}</div>
            )}

            {!checking && record && (
              <div className="overflow-hidden rounded-2xl border border-ed-line bg-ed-paper">
                <div className="flex items-center gap-3 bg-ed-mint px-6 py-4 text-ed-mint-ink">
                  <I.CheckCircle size={26} />
                  <div>
                    <p className="text-sm font-bold uppercase tracking-wide">Verified</p>
                    <p className="text-xs">Issued by the listed provider</p>
                  </div>
                </div>
                <dl className="grid gap-x-6 gap-y-4 p-6 sm:grid-cols-2">
                  {[
                    ['Certificate', record.verification_ref],
                    ['Issuer', record.issuer],
                    ['Programme', record.programme],
                    ['Batch', record.batch],
                    ['Issued on', record.issued_on],
                  ].map(([label, value]) => (
                    <div key={label}>
                      <dt className="text-xs uppercase tracking-wide text-ed-muted">{label}</dt>
                      <dd className="mt-0.5 text-sm font-medium text-ed-ink">{value}</dd>
                    </div>
                  ))}
                </dl>
                <div className="border-t border-ed-line bg-ed-cream px-6 py-4">
                  <p className="text-xs text-ed-muted">
                    This confirms issue details only. Contact the issuer for the full record.
                  </p>
                </div>
              </div>
            )}

            {!checking && notFound && (
              <div className="rounded-2xl border border-ed-line bg-ed-paper p-6 text-center">
                <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-full bg-ed-butter text-ed-ink">
                  <I.Search size={26} />
                </div>
                <p className="mt-4 font-bold text-ed-ink">No certificate found</p>
                <p className="mx-auto mt-1 max-w-sm text-sm text-ed-body">
                  Check the reference for typos. If it still fails, contact the issuer that printed it.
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
