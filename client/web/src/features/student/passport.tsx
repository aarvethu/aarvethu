'use client';
// features/student/passport.tsx — Digital Admission Passport (v4 target flow).
//
// One verified student identity page: session identity, KYC documents and the
// application/admission records the student actually owns. Every value comes
// from a real endpoint; a field the student has not filled renders as "—" with
// the link to the section that owns it, never a placeholder value.

import { useRouter } from 'next/navigation';
import { Btn } from '@/components/ui';
import { I } from '@/components/ui/icons';
import { StudentCard } from '@/components/ui/student-card';
import { StudentPageShell } from '@/components/ui/student-page-shell';
import { QrCode } from '@/components/ui/qr-code';
import { StudentBadge, StudentSkeleton } from '@/components/ui/student-feedback';
import { useRoleGate } from '@/components/need-login';
import { useAuth } from '@/lib/auth-context';
import { STATUS_LABEL } from '@/lib/admissions-constants';
import { useApplications, useTimeline } from '@/features/admissions/hooks';
import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { api, apiErrorMessage } from '@/lib/api-client';
import {
  certificateOwnerLine,
  certificateStatusLabel,
  certificateStatusVariant,
  parseCertificatesResponse,
} from '@/lib/certificate-flow';
import { C } from '@/lib/tokens';
import { useStudentProfile } from '@/features/student/hooks';
import { KycDocumentsCard, useKYCDocuments } from '@/features/student/kyc-upload';

function value(v?: string | null) {
  return v && v.trim() ? v : '—';
}

// DigiLockerNotice reports the V4 §02/§03 issuer hook state. Manual vault
// upload ships first; the hook says "enabled" only once the server config
// carries an issuer URL.
function DigiLockerNotice() {
  const { data } = useQuery({
    queryKey: ['digilocker-issuer'],
    queryFn: () => api<{ enabled: boolean; message?: string }>('/student/digilocker/issuer'),
  });
  if (!data || data.enabled) return null;
  return (
    <p className="rounded-2xl border p-3 text-sm" style={{ borderColor: C.border, color: C.body }}>
      {data.message ?? 'Upload documents in your vault. DigiLocker is not enabled.'}
    </p>
  );
}

function shortDate(iso?: string | null) {
  return iso ? iso.slice(0, 10) : '';
}

function Field({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="rounded-2xl bg-lumina-muted/50 p-3">
      <p className="text-[10px] font-medium text-lumina-muted-foreground">{label}</p>
      <p className="mt-1 truncate text-sm font-semibold text-lumina-foreground">{children}</p>
    </div>
  );
}

function StatusLine({
  label,
  ok,
  detail,
  href,
  onGo,
}: {
  label: string;
  ok: boolean;
  detail: string;
  href?: string;
  onGo: (href: string) => void;
}) {
  return (
    <div className="flex items-center justify-between gap-3 rounded-2xl bg-lumina-muted/50 p-3">
      <div className="min-w-0">
        <p className="text-sm font-semibold text-lumina-foreground">{label}</p>
        <p className="mt-0.5 text-[11px] text-lumina-muted-foreground">{detail}</p>
      </div>
      {ok ? (
        <StudentBadge variant="success">Verified</StudentBadge>
      ) : href ? (
        <Btn variant="ghost" onClick={() => onGo(href)} className="shrink-0">
          Fix
        </Btn>
      ) : (
        <StudentBadge variant="warning">Pending</StudentBadge>
      )}
    </div>
  );
}

function ApplicationTimeline({ id }: { id: string }) {
  const { data, isLoading } = useTimeline(id);
  const entries = data?.timeline ?? [];
  if (isLoading) return <p className="mt-2 text-xs text-lumina-muted-foreground">Loading…</p>;
  if (entries.length === 0) return <p className="mt-2 text-xs text-lumina-muted-foreground">No stages yet.</p>;
  return (
    <ol className="mt-2 space-y-1 border-l border-lumina-border pl-3">
      {entries.map((e) => (
        <li key={e.id} className="text-xs text-lumina-muted-foreground">
          <span className="font-medium text-lumina-foreground">{STATUS_LABEL[e.status] || e.status}</span>
          {' · '}
          {shortDate(e.created_at)}
          {e.note ? ` · ${e.note}` : ''}
        </li>
      ))}
    </ol>
  );
}

function CertificatesCard({
  ready,
  name,
  studentCode,
}: {
  ready: boolean;
  name?: string;
  studentCode?: string;
}) {
  const query = useQuery({
    queryKey: ['student-certificates'],
    queryFn: async () => parseCertificatesResponse(await api<unknown>('/student/certificates')),
    enabled: ready,
  });
  const rows = query.data ?? [];
  const owner = certificateOwnerLine(name, studentCode);

  return (
    <section id="certificates">
      <StudentCard className="p-6">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="min-w-0">
            <h2 className="text-2xl font-semibold text-lumina-foreground">Certificates</h2>
            <p className="mt-1 text-sm text-lumina-muted-foreground">
              Earned certificates and original returns linked to {owner}. Only records issued to
              your account are shown.
            </p>
          </div>
          <StudentBadge variant="success">Your record</StudentBadge>
        </div>
        {query.isLoading ? (
          <div className="mt-4 space-y-2">
            <StudentSkeleton className="h-16 rounded-2xl" />
            <StudentSkeleton className="h-16 rounded-2xl" />
          </div>
        ) : query.isError ? (
          <div className="mt-4 flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-red-200 bg-red-50 p-4 text-sm text-red-700">
            <span>{apiErrorMessage(query.error, 'Could not load your certificates.')}</span>
            <Btn size="sm" variant="ghost" onClick={() => query.refetch()}>
              Retry
            </Btn>
          </div>
        ) : rows.length === 0 ? (
          <p className="mt-4 rounded-2xl bg-lumina-muted/60 p-4 text-sm text-lumina-muted-foreground">
            No certificates yet. Earned certificates and original returns appear here once your
            college records them.
          </p>
        ) : (
          <div className="mt-4 divide-y divide-lumina-border">
            {rows.map((cert) => (
              <div key={cert.id} className="py-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="min-w-0">
                    <p className="truncate text-sm font-semibold tabular-nums text-lumina-foreground">
                      Application {cert.app_number}
                    </p>
                    <p className="mt-0.5 text-[11px] text-lumina-muted-foreground">
                      Verified record for {owner}
                    </p>
                  </div>
                  <StudentBadge variant={certificateStatusVariant(cert.status)}>
                    {certificateStatusLabel(cert.status)}
                  </StudentBadge>
                </div>
                {(cert.courier_ref || cert.note) && (
                  <p className="mt-2 text-xs text-lumina-muted-foreground">
                    {cert.courier_ref ? `Courier ref ${cert.courier_ref}` : ''}
                    {cert.courier_ref && cert.note ? ' · ' : ''}
                    {cert.note || ''}
                  </p>
                )}
              </div>
            ))}
          </div>
        )}
      </StudentCard>
    </section>
  );
}

export function AdmissionPassport() {
  const { user, ready, gateNode } = useRoleGate('student');
  const router = useRouter();
  const profile = useStudentProfile(ready);
  const kyc = useKYCDocuments(ready);
  const apps = useApplications(ready);
  const [openTimelineId, setOpenTimelineId] = useState<string | null>(null);

  if (!ready || !user) return <>{gateNode}</>;

  const personal = profile.data?.profile.personal;
  const academic = profile.data?.profile.academic;
  const documents = kyc.data?.documents || [];
  const current = documents.find((d) => d.is_current);
  const applications = apps.data?.applications || [];
  const confirmed = applications.find((a) => a.status === 'confirmed' || a.admission_number);
  const emailOk = !!user.email_verified_at;
  const mobileOk = !!user.mobile_verified_at;
  const docOk = !!current?.is_verified;

  const steps = [
    { label: 'Account verified', done: emailOk && mobileOk },
    { label: 'ID document verified', done: docOk },
    { label: 'Applications submitted', done: applications.length > 0 },
    { label: 'Admission confirmed', done: !!confirmed },
  ];
  const currentStep = steps.findIndex((s) => !s.done);
  const origin = typeof window !== 'undefined' ? window.location.origin : '';
  const passportUrl = `${origin}/passport?student=${encodeURIComponent(user.student_id || '')}`;

  return (
    <StudentPageShell>
      <div className="space-y-4">
        <StudentCard className="p-6">
          <div className="flex flex-wrap items-start justify-between gap-4">
            <div className="min-w-0">
              <p className="text-[11px] font-medium text-lumina-muted-foreground">
                Admission Passport
              </p>
              <h1 className="type-h1 mt-1 truncate text-lumina-foreground">{user.name}</h1>
              <div className="mt-2 flex flex-wrap items-center gap-2">
                <StudentBadge variant="info">
                  <I.Hash size={11} className="mr-1 inline" />
                  {value(user.student_id)}
                </StudentBadge>
                <StudentBadge variant={emailOk ? 'success' : 'warning'}>
                  {emailOk ? 'Email verified' : 'Email not verified'}
                </StudentBadge>
                <StudentBadge variant={mobileOk ? 'success' : 'warning'}>
                  {mobileOk ? 'Mobile verified' : 'Mobile not verified'}
                </StudentBadge>
                <StudentBadge variant={docOk ? 'success' : 'warning'}>
                  {docOk ? 'ID verified' : 'ID pending'}
                </StudentBadge>
              </div>
              {confirmed && (
                <p className="mt-3 text-sm text-lumina-muted-foreground">
                  Admission number{' '}
                  <span className="font-semibold text-lumina-foreground">
                    {value(confirmed.admission_number)}
                  </span>{' '}
                  · {confirmed.college_name}
                </p>
              )}
              <div className="mt-3 flex flex-wrap gap-2 print:hidden">
                <Btn variant="outline" onClick={() => window.print()}>
                  <I.Download size={15} className="mr-2 inline" />
                  Print passport
                </Btn>
                <Btn tone="trust" onClick={() => router.push('/applications')}>
                  Applications
                </Btn>
              </div>
            </div>
            <div className="flex shrink-0 flex-col items-center gap-1">
              <QrCode value={passportUrl} size={104} label="Admission Passport QR code" />
              <span className="text-[10px] text-lumina-muted-foreground">Scan to open passport</span>
            </div>
          </div>
        </StudentCard>

        <StudentCard className="p-6">
          <h2 className="text-sm font-bold uppercase tracking-wide text-lumina-muted-foreground">Progress</h2>
          <ol className="mt-3 grid grid-cols-2 gap-2 sm:grid-cols-4">
            {steps.map((step, idx) => {
              const isCurrent = !step.done && idx === currentStep;
              return (
                <li
                  key={step.label}
                  className={`flex items-center gap-2 rounded-2xl p-3 ${
                    step.done
                      ? 'bg-[#D3F1E3] text-[#0A5C3D]'
                      : isCurrent
                        ? 'bg-[#FFE2CF] text-[#9A3412]'
                        : 'bg-lumina-muted/60 text-lumina-muted-foreground'
                  }`}
                >
                  <span
                    className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full text-xs font-bold"
                    style={{
                      background: step.done ? '#0A5C3D' : isCurrent ? '#FF6600' : 'var(--lumina-muted)',
                      color: step.done || isCurrent ? '#fff' : 'var(--lumina-muted-foreground)',
                    }}
                  >
                    {step.done ? '✓' : idx + 1}
                  </span>
                  <span className="text-xs font-semibold leading-tight">{step.label}</span>
                </li>
              );
            })}
          </ol>
        </StudentCard>

        <div className="grid gap-4 lg:grid-cols-12">
          <div className="space-y-4 lg:col-span-5">
            <StudentCard className="p-6">
              <div className="flex items-center justify-between gap-3">
                <h2 className="text-2xl font-semibold text-lumina-foreground">Identity</h2>
                <Btn variant="ghost" onClick={() => router.push('/profile?tab=personal')}>
                  Edit
                </Btn>
              </div>
              <div className="mt-4 grid gap-2 sm:grid-cols-2">
                <Field label="Email">{value(user.email)}</Field>
                <Field label="Mobile">{value(user.mobile)}</Field>
                <Field label="Date of birth">{value(personal?.dob)}</Field>
                <Field label="State">{value(personal?.state)}</Field>
                <Field label="12th marks">{value(academic?.twelfth)}</Field>
                <Field label="Entrance exam">{value(academic?.entrance_exam)}</Field>
              </div>
            </StudentCard>

            <StudentCard className="p-6">
              <h2 className="text-2xl font-semibold text-lumina-foreground">Verification</h2>
              <div className="mt-4 space-y-2">
                <StatusLine
                  label="Email"
                  ok={emailOk}
                  detail={emailOk ? `Verified ${shortDate(user.email_verified_at)}` : 'Sign in with Google to verify'}
                  href={emailOk ? undefined : '/login'}
                  onGo={router.push}
                />
                <StatusLine
                  label="Mobile"
                  ok={mobileOk}
                  detail={mobileOk ? `Verified ${shortDate(user.mobile_verified_at)}` : 'Firebase SMS verification pending'}
                  href={mobileOk ? undefined : '/verify-mobile'}
                  onGo={router.push}
                />
                <StatusLine
                  label="Identity document"
                  ok={docOk}
                  detail={
                    current
                      ? `${current.file_name} · uploaded ${shortDate(current.created_at)}`
                      : 'No document uploaded'
                  }
                  href={docOk ? undefined : '/profile?tab=kyc'}
                  onGo={router.push}
                />
              </div>
            </StudentCard>
          </div>

          <div className="space-y-4 lg:col-span-7">
            <DigiLockerNotice />
            <KycDocumentsCard />

            <StudentCard className="p-6">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <h2 className="text-2xl font-semibold text-lumina-foreground">Applications</h2>
                <Btn variant="ghost" onClick={() => router.push('/applications')}>
                  Open tracker
                </Btn>
              </div>
              {apps.isLoading ? (
                <p className="mt-4 text-sm text-lumina-muted-foreground">Loading…</p>
              ) : applications.length === 0 ? (
                <p className="mt-4 rounded-2xl bg-lumina-muted/60 p-4 text-sm text-lumina-muted-foreground">
                  No applications yet.
                </p>
              ) : (
                <div className="mt-4 divide-y divide-lumina-border">
                  {applications.map((a) => (
                    <div key={a.id} className="py-3">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="min-w-0">
                          <p className="truncate text-sm font-semibold text-lumina-foreground">
                            {a.college_name}
                          </p>
                          <p className="mt-0.5 truncate text-[11px] text-lumina-muted-foreground">
                            {a.course_name} · {a.app_number}
                            {a.admission_number ? ` · Admission ${a.admission_number}` : ''}
                          </p>
                        </div>
                        <div className="flex items-center gap-2">
                          <Btn
                            size="sm"
                            variant="ghost"
                            onClick={() => setOpenTimelineId((cur) => (cur === a.id ? null : a.id))}
                          >
                            {openTimelineId === a.id ? 'Hide timeline' : 'Timeline'}
                          </Btn>
                          <StudentBadge variant={a.status === 'confirmed' ? 'success' : 'info'}>
                            {STATUS_LABEL[a.status] || a.status}
                          </StudentBadge>
                        </div>
                      </div>
                      {openTimelineId === a.id && <ApplicationTimeline id={a.id} />}
                    </div>
                  ))}
                </div>
              )}
            </StudentCard>

            <CertificatesCard ready={ready} name={user.name} studentCode={user.student_id} />
          </div>
        </div>
      </div>
    </StudentPageShell>
  );
}

