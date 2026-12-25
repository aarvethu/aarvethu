'use client';

import { useState } from 'react';
import { Btn } from '@/components/ui';
import { StudentCard } from '@/components/ui/student-card';
import { StudentInlineError, StudentSkeleton } from '@/components/ui/student-feedback';
import { useStudentGuide } from '@/features/guide/hooks';
import {
  CONSENT_COPY,
  consentStatusLabel,
  formatConsentDuration,
  type GuideConsent,
} from '@/lib/consent-copy';
import { useGrantConsent, useRevokeConsent, useStudentConsents } from './consent-hooks';

function timestamp(value: string | null): string {
  if (!value) return '—';
  const d = new Date(value);
  return Number.isNaN(d.getTime()) ? value : d.toLocaleString();
}

export function ConsentCentreSection() {
  const { data, isLoading, error } = useStudentConsents();
  const { data: dash, isLoading: guideLoading } = useStudentGuide();
  const grant = useGrantConsent();
  const revoke = useRevokeConsent();
  const [sharingConsent, setSharingConsent] = useState(false);
  const [confirming, setConfirming] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);

  if (isLoading || guideLoading) {
    return (
      <StudentCard className="p-5">
        <h2 className="text-lg font-bold">{CONSENT_COPY.sectionLabel}</h2>
        <div className="mt-4 space-y-2">
          <StudentSkeleton className="h-4 w-1/2" />
          <StudentSkeleton className="h-4 w-2/3" />
          <StudentSkeleton className="h-10 w-32" />
        </div>
      </StudentCard>
    );
  }
  if (error) {
    return (
      <StudentCard className="p-5">
        <h2 className="text-lg font-bold">{CONSENT_COPY.sectionLabel}</h2>
        <div className="mt-4">
          <StudentInlineError>{error.message}</StudentInlineError>
        </div>
      </StudentCard>
    );
  }

  const consents = data?.consents ?? [];
  const scope = data?.scope;
  const guideId = dash?.enrollment?.guide_id || '';
  const guideName =
    dash?.enrollment?.guide_name ||
    consents.find((c) => c.guide_id === guideId)?.guide_name ||
    '';
  const activeForGuide = consents.find((c) => c.guide_id === guideId && c.active);
  const savedReference =
    grant.data?.reference ||
    (activeForGuide ? activeForGuide.reference : '');

  function onGrant() {
    if (!guideId || !sharingConsent) return;
    setActionError(null);
    grant.mutate(
      { guideId },
      { onError: (err) => setActionError(err.message), onSuccess: () => setSharingConsent(false) },
    );
  }

  function onRevoke(guide: string) {
    setActionError(null);
    revoke.mutate(
      { guideId: guide },
      {
        onError: (err) => setActionError(err.message),
        onSettled: () => setConfirming(null),
      },
    );
  }

  return (
    <div className="space-y-4">
      <StudentCard className="p-5">
        <h2 className="text-lg font-bold">{CONSENT_COPY.sectionLabel}</h2>
        <p className="mt-0.5 text-sm text-lumina-muted-foreground">
          {CONSENT_COPY.grantHeading}
        </p>

        {!guideId ? (
          <p className="mt-4 text-sm text-lumina-muted-foreground">{CONSENT_COPY.noGuide}</p>
        ) : (
          <div className="mt-4 space-y-3">
            <p className="text-sm text-lumina-muted-foreground">{CONSENT_COPY.reviewLine}</p>
            <dl className="grid grid-cols-1 gap-2 rounded-2xl border border-lumina-border p-3 text-sm sm:grid-cols-2">
              <div>
                <dt className="text-[11px] font-semibold uppercase tracking-wide text-lumina-muted-foreground">Recipient</dt>
                <dd className="font-semibold">{guideName || guideId}</dd>
              </div>
              <div>
                <dt className="text-[11px] font-semibold uppercase tracking-wide text-lumina-muted-foreground">Purpose</dt>
                <dd>{scope?.purpose || '—'}</dd>
              </div>
              <div>
                <dt className="text-[11px] font-semibold uppercase tracking-wide text-lumina-muted-foreground">Fields</dt>
                <dd>{scope?.fields?.join(', ') || '—'}</dd>
              </div>
              <div>
                <dt className="text-[11px] font-semibold uppercase tracking-wide text-lumina-muted-foreground">Contact channel</dt>
                <dd>{scope?.contact_channel || '—'}</dd>
              </div>
              <div>
                <dt className="text-[11px] font-semibold uppercase tracking-wide text-lumina-muted-foreground">Duration</dt>
                <dd>{scope ? formatConsentDuration(scope.duration_days) : '—'}</dd>
              </div>
              <div>
                <dt className="text-[11px] font-semibold uppercase tracking-wide text-lumina-muted-foreground">Status</dt>
                <dd>
                  {activeForGuide
                    ? `${consentStatusLabel(activeForGuide)} · ${CONSENT_COPY.savedPrefix} ${activeForGuide.reference}`
                    : 'Not granted'}
                </dd>
              </div>
            </dl>

            <label className="flex items-start gap-2 text-sm">
              <input
                type="checkbox"
                className="mt-0.5 h-4 w-4"
                checked={sharingConsent}
                onChange={(e) => setSharingConsent(e.target.checked)}
                disabled={!!activeForGuide}
              />
              <span>
                {CONSENT_COPY.sharingLabel}
                {!sharingConsent && !activeForGuide && (
                  <span className="block text-xs text-lumina-muted-foreground">
                    {CONSENT_COPY.untickedHint}
                  </span>
                )}
              </span>
            </label>

            {activeForGuide ? (
              <p className="text-sm font-semibold">
                {CONSENT_COPY.savedPrefix} {savedReference}
              </p>
            ) : (
              <Btn onClick={onGrant} disabled={!sharingConsent || grant.isPending}>
                {grant.isPending ? 'Saving…' : CONSENT_COPY.grantButton}
              </Btn>
            )}
            {grant.error && <StudentInlineError>{grant.error.message}</StudentInlineError>}
          </div>
        )}
      </StudentCard>

      <StudentCard className="p-5">
        <h3 className="text-base font-bold">{CONSENT_COPY.revokeHeading}</h3>
        {consents.length === 0 ? (
          <p className="mt-3 text-sm text-lumina-muted-foreground">
            No permissions have been granted yet.
          </p>
        ) : (
          <ul className="mt-4 space-y-3">
            {consents.map((c: GuideConsent) => (
              <li key={c.reference} className="rounded-2xl border border-lumina-border p-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <p className="font-semibold">{c.guide_name || c.guide_id}</p>
                    <p className="text-xs text-lumina-muted-foreground">
                      {consentStatusLabel(c)} · Reference {c.reference}
                    </p>
                    <p className="text-xs text-lumina-muted-foreground">
                      Granted {timestamp(c.granted_at)}
                      {c.revoked_at ? ` · Revoked ${timestamp(c.revoked_at)}` : ''}
                      {c.expires_at && c.active ? ` · Expires ${timestamp(c.expires_at)}` : ''}
                    </p>
                  </div>
                  {c.active && (
                    confirming === c.guide_id ? (
                      <div className="flex gap-2">
                        <Btn
                          variant="outline"
                          onClick={() => onRevoke(c.guide_id)}
                          disabled={revoke.isPending}
                        >
                          {CONSENT_COPY.confirmRevoke}
                        </Btn>
                        <Btn variant="outline" onClick={() => setConfirming(null)}>
                          {CONSENT_COPY.cancel}
                        </Btn>
                      </div>
                    ) : (
                      <Btn variant="outline" onClick={() => setConfirming(c.guide_id)}>
                        {CONSENT_COPY.revokeButton}
                      </Btn>
                    )
                  )}
                </div>
                {!c.active && c.revoked_at && (
                  <p className="mt-2 text-xs text-lumina-muted-foreground">
                    {CONSENT_COPY.revokedNotice} {CONSENT_COPY.maskedNotice}
                  </p>
                )}
              </li>
            ))}
          </ul>
        )}
        {revoke.error && (
          <div className="mt-3">
            <StudentInlineError>{revoke.error.message}</StudentInlineError>
          </div>
        )}
      </StudentCard>

      {actionError && <StudentInlineError>{actionError}</StudentInlineError>}
    </div>
  );
}
