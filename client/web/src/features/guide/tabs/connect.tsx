// features/guide/tabs/connect.tsx — V4.0 Batch 2 guide surfaces:
// Student Connect referral codes, payable invoices (guide → AARVETHU) and
// external-admission evidence submitted for verification (Dec 31, ADR-0003:
// private proof upload, unchecked G09 declaration, needs_proof, legal history).
'use client';
import { useState } from 'react';
import { useInfiniteQuery, useQuery, useQueryClient } from '@tanstack/react-query';
import { StudentCard } from '@/components/ui/student-card';
import { EmptyState, Btn, TInput } from '@/components/ui';
import { StudentBadge, StudentSkeleton } from '@/components/ui/student-feedback';
import { T, C } from '@/lib/tokens';
import { api, ApiError } from '@/lib/api-client';

interface ReferralRow {
  id: string;
  code: string;
  status: string;
  credits_reserved: number;
  created_at: string;
}

interface InvoiceRow {
  id: string;
  invoice_no: string;
  period: string;
  due_date: string;
  amount: number;
  status: string;
}

interface ExternalAdmissionRow {
  id: string;
  payer_role?: string;
  college_name: string;
  course_label: string;
  student_mobile: string;
  created_at: string;
  status: string;
  credit_state?: string;
  credit_amount?: number;
  proof_mime?: string;
  proof_uploaded?: boolean;
  needs_proof_deadline?: string;
  refund_expiry_at?: string;
  review_reason?: string;
  dispute_status?: string;
}

interface LegalAgreement {
  id: string;
  title: string;
  version: string;
  required?: boolean;
  note?: string;
  text_hash?: string;
}

interface LegalAcceptance {
  id: string;
  agreement_id: string;
  version: string;
  action: string;
  ref_id?: string;
  outcome?: string;
  accepted_at: string;
}

export function ReferralsTab() {
  const qc = useQueryClient();
  const { data, isLoading } = useQuery({
    queryKey: ['guide-referrals'],
    queryFn: () => api<{ referrals: ReferralRow[] }>('/guide/referrals'),
  });
  const rows = data?.referrals ?? [];

  const mint = async () => {
    await api('/guide/referrals', { method: 'POST', body: JSON.stringify({}) });
    await qc.invalidateQueries({ queryKey: ['guide-referrals'] });
  };

  if (isLoading) return <StudentSkeleton />;
  return (
    <StudentCard className="space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="text-2xl font-semibold" style={{ color: T.trust }}>Student Connect</h2>
        <Btn size="sm" onClick={mint}>Create referral code</Btn>
      </div>
      <p className="text-sm" style={{ color: C.body }}>
        Each code reserves credits until your student joins.
      </p>
      {rows.length === 0 ? (
        <EmptyState title="No referral codes yet" description="Mint one and share it with a student." />
      ) : (
        rows.map((r) => (
          <div key={r.id} className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border p-3" style={{ borderColor: C.border }}>
            <p className="font-mono text-sm font-semibold" style={{ color: T.trust }}>{r.code}</p>
            <p className="text-[11px]" style={{ color: C.faint }}>{r.credits_reserved} credits reserved · {r.created_at}</p>
            <StudentBadge variant={r.status === 'joined' ? 'success' : r.status === 'cancelled' ? 'danger' : 'info'}>{r.status}</StudentBadge>
          </div>
        ))
      )}
    </StudentCard>
  );
}

export function InvoicesTab() {
  const { data, isLoading } = useQuery({
    queryKey: ['guide-invoices'],
    queryFn: () => api<{ invoices: InvoiceRow[] }>('/guide/invoices'),
  });
  const rows = data?.invoices ?? [];
  if (isLoading) return <StudentSkeleton />;
  return (
    <StudentCard className="space-y-3">
      <h2 className="text-2xl font-semibold" style={{ color: T.trust }}>Payable invoices</h2>
      <p className="text-sm" style={{ color: C.body }}>
        Invoices payable by you to AARVETHU — not a payout.
      </p>
      {rows.length === 0 ? (
        <EmptyState title="No invoices" description="Invoices appear here when AARVETHU bills your admissions." />
      ) : (
        rows.map((i) => (
          <div key={i.id} className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border p-3" style={{ borderColor: C.border }}>
            <div>
              <p className="text-sm font-semibold" style={{ color: T.trust }}>{i.invoice_no}</p>
              <p className="text-[11px]" style={{ color: C.faint }}>{i.period} · due {i.due_date}</p>
            </div>
            <p className="text-sm font-semibold" style={{ color: T.trust }}>₹{i.amount}</p>
            <StudentBadge variant={i.status === 'paid' ? 'success' : i.status === 'void' ? 'danger' : 'warning'}>{i.status}</StudentBadge>
          </div>
        ))
      )}
    </StudentCard>
  );
}

function newIdempotencyKey(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID();
  }
  return `ext-${Date.now()}-${Math.random().toString(36).slice(2, 14)}`;
}

function statusVariant(status: string): 'success' | 'danger' | 'warning' | 'info' {
  if (status === 'approved' || status === 'verified') return 'success';
  if (status === 'rejected') return 'danger';
  if (status === 'needs_proof' || status === 'disputed' || status === 'pending') return 'warning';
  return 'info';
}

function statusLabel(status: string): string {
  return status.replace(/_/g, ' ');
}

const emptyExternalForm = { student_mobile: '', college_name: '', course_label: '' };

// LegalAcceptanceGate — reusable G01–G13 register: every checkbox starts
// unchecked and links to its agreement text; acceptance posts the server hash.
export function LegalAcceptanceGate({
  onAccepted,
  acceptId = 'G09',
}: {
  onAccepted?: (accepted: boolean) => void;
  acceptId?: string;
}) {
  const qc = useQueryClient();
  const { data } = useQuery({
    queryKey: ['legal-agreements'],
    queryFn: () => api<{ agreements: LegalAgreement[] }>('/guide/legal/agreements'),
  });
  const agreements = data?.agreements ?? [];
  const [checked, setChecked] = useState<Record<string, boolean>>({});
  const [msg, setMsg] = useState('');

  const accept = async (a: LegalAgreement) => {
    setMsg('');
    try {
      await api('/guide/legal/accept', {
        method: 'POST',
        body: JSON.stringify({ agreement_id: a.id, version: a.version, text_hash: a.text_hash, action: 'external_admission_submit' }),
      });
      await qc.invalidateQueries({ queryKey: ['legal-acceptances'] });
      setChecked((c) => ({ ...c, [a.id]: true }));
      if (a.id === acceptId) onAccepted?.(true);
    } catch (e: unknown) {
      setMsg(e instanceof Error ? e.message : 'Could not record acceptance');
    }
  };

  return (
    <div className="rounded-2xl border p-3 space-y-2" style={{ borderColor: C.border }}>
      <p className="text-[11px] font-bold uppercase tracking-wide" style={{ color: C.muted }}>
        Guide Terms — accept before acting
      </p>
      {agreements.length === 0 ? (
        <p className="text-[11px]" style={{ color: C.faint }}>Loading agreement register…</p>
      ) : (
        <ul className="space-y-1.5 max-h-56 overflow-y-auto pr-1">
          {agreements.map((a) => (
            <li key={a.id} className="flex items-start gap-2 text-[11px]" style={{ color: C.body }}>
              <input
                type="checkbox"
                id={`legal-${a.id}`}
                checked={!!checked[a.id]}
                onChange={(e) => {
                  if (e.target.checked) void accept(a);
                  else {
                    setChecked((c) => ({ ...c, [a.id]: false }));
                    if (a.id === acceptId) onAccepted?.(false);
                  }
                }}
                className="mt-0.5"
              />
              <label htmlFor={`legal-${a.id}`} className="cursor-pointer">
                <span className="font-semibold" style={{ color: T.ink }}>{a.id} · {a.title}</span> ({a.version})
                {a.note ? <span style={{ color: C.faint }}> — {a.note}</span> : null}
                {a.required ? <span style={{ color: C.danger }}> · required</span> : null}
              </label>
            </li>
          ))}
        </ul>
      )}
      {msg ? <p className="text-[11px]" style={{ color: C.danger }}>{msg}</p> : null}
    </div>
  );
}

// LegalAcceptanceHistory — G13 downloadable acceptance history.
function LegalAcceptanceHistory() {
  const { data, isLoading } = useQuery({
    queryKey: ['legal-acceptances'],
    queryFn: () => api<{ acceptances: LegalAcceptance[] }>('/guide/legal/acceptances'),
  });
  const rows = data?.acceptances ?? [];
  const download = () => {
    const blob = new Blob([JSON.stringify(rows, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'aarvethu-legal-acceptances.json';
    a.click();
    URL.revokeObjectURL(url);
  };
  return (
    <div className="space-y-2">
      <div className="flex items-center justify-between gap-2">
        <p className="text-[11px] font-bold uppercase tracking-wide" style={{ color: C.muted }}>G13 — Acceptance history</p>
        {rows.length > 0 ? <Btn size="sm" variant="ghost" onClick={download}>Download</Btn> : null}
      </div>
      {isLoading ? (
        <p className="text-[11px]" style={{ color: C.faint }}>Loading…</p>
      ) : rows.length === 0 ? (
        <p className="text-[11px]" style={{ color: C.faint }}>No acceptances recorded yet.</p>
      ) : (
        rows.slice(0, 8).map((a) => (
          <p key={a.id} className="text-[11px]" style={{ color: C.body }}>
            <span className="font-semibold" style={{ color: T.ink }}>{a.agreement_id} {a.version}</span> · {a.action} · {a.accepted_at}
          </p>
        ))
      )}
    </div>
  );
}

export function ExternalAdmissionsTab({ role = 'guide' }: { role?: 'guide' | 'college' }) {
  const qc = useQueryClient();
  const { data, isLoading, hasNextPage, fetchNextPage, isFetchingNextPage } = useInfiniteQuery({
    queryKey: [`${role}-external`],
    initialPageParam: '',
    queryFn: async ({ pageParam }) => {
      try {
        const res = await api<{ admissions?: ExternalAdmissionRow[]; next_cursor?: string } | ExternalAdmissionRow[]>(
          `/${role}/external-admissions?limit=30${pageParam ? `&cursor=${encodeURIComponent(pageParam)}` : ''}`,
        );
        if (Array.isArray(res)) return { admissions: res, next_cursor: undefined };
        return { admissions: res.admissions ?? [], next_cursor: res.next_cursor };
      } catch (e) {
        if (e instanceof ApiError && e.status === 404) return { admissions: [], next_cursor: undefined };
        throw e;
      }
    },
    getNextPageParam: (last) => last.next_cursor || undefined,
  });
  const rows = data?.pages.flatMap((p) => p.admissions) ?? [];
  const [form, setForm] = useState(emptyExternalForm);
  const [idemKey, setIdemKey] = useState(newIdempotencyKey);
  const [proof, setProof] = useState<File | null>(null);
  const [declared, setDeclared] = useState(false);
  const [g09Accepted, setG09Accepted] = useState(false);
  const [msg, setMsg] = useState('');
  const [okMsg, setOkMsg] = useState('');
  const [proofFor, setProofFor] = useState<string | null>(null);
  const [proofFile, setProofFile] = useState<File | null>(null);

  const refresh = async () => {
    await qc.invalidateQueries({ queryKey: [`${role}-external`] });
    await qc.invalidateQueries({ queryKey: ['legal-acceptances'] });
    await qc.invalidateQueries({ queryKey: ['guide-wallet'] });
    await qc.invalidateQueries({ queryKey: ['college-wallet'] });
  };

  const uploadProof = async (claimId: string, file: File) => {
    setMsg('');
    setOkMsg('');
    if (file.size > 5 * 1024 * 1024) {
      setMsg('Proof must be at most 5 MB (PDF, JPG or PNG).');
      return;
    }
    const fd = new FormData();
    fd.append('proof', file);
    try {
      await api(`/${role}/external-admissions/${claimId}/proof`, { method: 'POST', body: fd });
      setProofFor(null);
      setProofFile(null);
      setOkMsg('Proof uploaded — the claim is back in review.');
      await refresh();
    } catch (e: unknown) {
      setMsg(e instanceof Error ? e.message : 'Could not upload proof');
    }
  };

  const submit = async () => {
    setMsg('');
    setOkMsg('');
    if (!declared || !g09Accepted) {
      setMsg('Tick the G09 declaration checkbox before submitting.');
      return;
    }
    if (proof && proof.size > 5 * 1024 * 1024) {
      setMsg('Proof must be at most 5 MB (PDF, JPG or PNG).');
      return;
    }
    const fd = new FormData();
    fd.append('student_mobile', form.student_mobile);
    fd.append('college_name', form.college_name);
    fd.append('course_label', form.course_label);
    fd.append('declaration_version', 'v1');
    fd.append('idempotency_key', idemKey);
    if (proof) fd.append('proof', proof);
    try {
      await api(`/${role}/external-admissions/submit`, {
        method: 'POST',
        headers: { 'Idempotency-Key': idemKey },
        body: fd,
      });
      setForm(emptyExternalForm);
      setProof(null);
      setDeclared(false);
      setG09Accepted(false);
      setIdemKey(newIdempotencyKey());
      setOkMsg('Submitted — 500 credits are held under review.');
      await refresh();
    } catch (e: unknown) {
      setMsg(e instanceof Error ? e.message : 'Could not submit');
    }
  };

  if (isLoading) return <StudentSkeleton />;
  return (
    <StudentCard className="space-y-4">
      <div>
        <h2 className="text-2xl font-semibold" style={{ color: T.trust }}>
          {role === 'college' ? 'External activations' : 'External admissions'}
        </h2>
        <p className="text-sm max-w-[72ch]" style={{ color: C.body }}>
          Off-platform admission activation: 500 credits held from your wallet until verified. Never charged to the student.
        </p>
      </div>

      <ol className="grid grid-cols-2 gap-2 sm:grid-cols-5" aria-label="External admission review steps">
        {['Claim', 'Declaration', 'Proof', 'Support Check', 'Admin Approval'].map((step, i) => (
          <li key={step} className="rounded-xl bg-slate-50 px-3 py-2 text-[11px] font-semibold text-slate-700">
            <span className="mr-1 tabular-nums text-slate-500">{i + 1}</span>{step}
          </li>
        ))}
      </ol>

      <LegalAcceptanceGate acceptId="G09" onAccepted={setG09Accepted} />

      <div className="grid gap-2 sm:grid-cols-3">
        <TInput placeholder="Student mobile (10 digits)" value={form.student_mobile} onChange={(e) => setForm({ ...form, student_mobile: e.target.value })} />
        <TInput placeholder="College name" value={form.college_name} onChange={(e) => setForm({ ...form, college_name: e.target.value })} />
        <TInput placeholder="Course" value={form.course_label} onChange={(e) => setForm({ ...form, course_label: e.target.value })} />
      </div>
      <div className="space-y-1">
        <label className="text-[11px] font-semibold" style={{ color: C.body }} htmlFor="external-proof">
          Admission proof (required) — PDF, JPG or PNG, max 5 MB
        </label>
        <input
          id="external-proof"
          type="file"
          accept="application/pdf,image/jpeg,image/png"
          onChange={(e) => {
            const f = e.target.files?.[0] ?? null;
            if (f && f.size > 5 * 1024 * 1024) {
              setProof(null);
              setMsg('Proof must be at most 5 MB (PDF, JPG or PNG).');
              e.currentTarget.value = '';
              return;
            }
            if (f && !['application/pdf', 'image/jpeg', 'image/png'].includes(f.type)) {
              setProof(null);
              setMsg('Proof must be PDF, JPG or PNG.');
              e.currentTarget.value = '';
              return;
            }
            setMsg('');
            setProof(f);
          }}
          className="text-[11px]"
        />
        {proof ? <p className="text-[11px]" style={{ color: C.faint }}>{proof.name} · {(proof.size / 1024).toFixed(0)} KB</p> : null}
      </div>
      <label className="flex items-start gap-2 text-[11px]" style={{ color: C.body }} htmlFor="g09-declaration">
        <input
          id="g09-declaration"
          type="checkbox"
          checked={declared}
          onChange={(e) => setDeclared(e.target.checked)}
          className="mt-0.5"
        />
        <span>
          I confirm this admission is genuine, I have the student&apos;s consent to submit it, and I accept the
          Guide Terms declaration (G09 v1). Unchecked by default — you must tick it.
        </span>
      </label>
      <div className="flex flex-wrap items-center gap-3">
        <Btn size="sm" onClick={submit} disabled={!declared || !g09Accepted}>Submit for review (500 credits)</Btn>
        {msg && <p className="text-sm" style={{ color: C.danger }}>{msg}</p>}
        {okMsg && <p className="text-sm" style={{ color: T.growth }}>{okMsg}</p>}
      </div>

      {rows.length === 0 ? (
        <EmptyState title="Nothing submitted" description="Your evidence rows appear here with review status." />
      ) : (
        rows.map((a) => (
          <div key={a.id} className="rounded-2xl border p-3 space-y-2" style={{ borderColor: C.border }}>
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <p className="text-sm font-semibold" style={{ color: T.trust }}>{a.college_name} · {a.course_label}</p>
                <p className="text-[11px]" style={{ color: C.faint }}>
                  {a.student_mobile} · {a.created_at}
                  {a.credit_state && a.credit_state !== 'none' ? ` · ${a.credit_amount} credits ${a.credit_state}` : ''}
                  {a.proof_uploaded ? ' · proof on file' : ' · no proof yet'}
                </p>
                {a.needs_proof_deadline ? (
                  <p className="text-[11px]" style={{ color: C.danger }}>Proof required by {a.needs_proof_deadline}</p>
                ) : null}
                {a.refund_expiry_at ? (
                  <p className="text-[11px]" style={{ color: C.muted }}>Refund expiry: {a.refund_expiry_at}</p>
                ) : null}
                {a.status === 'rejected' && a.review_reason ? (
                  <p className="text-[11px]" style={{ color: C.danger }}>Reason: {a.review_reason}</p>
                ) : null}
                {a.dispute_status && a.dispute_status !== 'none' ? (
                  <p className="text-[11px]" style={{ color: C.danger }}>Dispute: {statusLabel(a.dispute_status)}</p>
                ) : null}
              </div>
              <StudentBadge variant={statusVariant(a.status)}>{statusLabel(a.status)}</StudentBadge>
            </div>
            {(a.status === 'needs_proof' || (!a.proof_uploaded && a.status === 'pending')) && (
              <div className="flex flex-wrap items-center gap-2">
                <input
                  type="file"
                  accept="application/pdf,image/jpeg,image/png"
                  className="text-[11px]"
                  onChange={(e) => {
                    const f = e.target.files?.[0];
                    if (f && (f.size > 5 * 1024 * 1024 || !['application/pdf', 'image/jpeg', 'image/png'].includes(f.type))) {
                      setMsg('Proof must be PDF, JPG or PNG, at most 5 MB.');
                      e.currentTarget.value = '';
                      return;
                    }
                    if (f) {
                      setProofFor(a.id);
                      setProofFile(f);
                      void uploadProof(a.id, f);
                    }
                  }}
                />
                {proofFor === a.id && proofFile ? <span className="text-[11px]" style={{ color: C.faint }}>Uploading {proofFile.name}…</span> : null}
              </div>
            )}
          </div>
        ))
      )}
      {hasNextPage ? (
        <Btn size="sm" variant="ghost" disabled={isFetchingNextPage} onClick={() => fetchNextPage()}>
          {isFetchingNextPage ? 'Loading…' : 'Load more'}
        </Btn>
      ) : null}

      <LegalAcceptanceHistory />
    </StudentCard>
  );
}
