// features/guide/tabs/connect.tsx — V4.0 Batch 2 guide surfaces:
// Student Connect referral codes, payable invoices (guide → AARVETHU) and
// external-admission evidence submitted for verification.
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
  college_name: string;
  course_label: string;
  student_mobile: string;
  created_at: string;
  status: string;
  credit_state?: string;
  credit_amount?: number;
  review_reason?: string;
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

const emptyExternalForm = { student_mobile: '', college_name: '', course_label: '', evidence_url: '' };

function newIdempotencyKey(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID();
  }
  return `ext-${Date.now()}-${Math.random().toString(36).slice(2, 14)}`;
}

export function ExternalAdmissionsTab() {
  const qc = useQueryClient();
  const { data, isLoading, hasNextPage, fetchNextPage, isFetchingNextPage } = useInfiniteQuery({
    queryKey: ['guide-external'],
    initialPageParam: '',
    queryFn: async ({ pageParam }) => {
      try {
        return await api<{ admissions: ExternalAdmissionRow[]; next_cursor?: string }>(
          `/guide/external-admissions?limit=30${pageParam ? `&cursor=${encodeURIComponent(pageParam)}` : ''}`,
        );
      } catch (e) {
        if (e instanceof ApiError && e.status === 404) return { admissions: [] };
        throw e;
      }
    },
    getNextPageParam: (last) => last.next_cursor || undefined,
  });
  const rows = data?.pages.flatMap((p) => p.admissions) ?? [];
  const [form, setForm] = useState(emptyExternalForm);
  const [idemKey, setIdemKey] = useState(newIdempotencyKey);
  const [msg, setMsg] = useState('');

  const submit = async () => {
    setMsg('');
    try {
      await api('/guide/external-admissions', {
        method: 'POST',
        headers: { 'Idempotency-Key': idemKey },
        body: JSON.stringify(form),
      });
      setForm(emptyExternalForm);
      setIdemKey(newIdempotencyKey());
      await qc.invalidateQueries({ queryKey: ['guide-external'] });
      await qc.invalidateQueries({ queryKey: ['guide-wallet'] });
    } catch (e: unknown) {
      setMsg(e instanceof Error ? e.message : 'Could not submit');
    }
  };

  if (isLoading) return <StudentSkeleton />;
  return (
    <StudentCard className="space-y-3">
      <h2 className="text-2xl font-semibold" style={{ color: T.trust }}>External admissions</h2>
      <p className="text-sm" style={{ color: C.body }}>
        Off-platform admissions: 500 credits held until support review.
      </p>
      <div className="grid gap-2 sm:grid-cols-2">
        <TInput placeholder="Student mobile (10 digits)" value={form.student_mobile} onChange={(e) => setForm({ ...form, student_mobile: e.target.value })} />
        <TInput placeholder="College name" value={form.college_name} onChange={(e) => setForm({ ...form, college_name: e.target.value })} />
        <TInput placeholder="Course" value={form.course_label} onChange={(e) => setForm({ ...form, course_label: e.target.value })} />
        <TInput placeholder="Evidence URL (optional)" value={form.evidence_url} onChange={(e) => setForm({ ...form, evidence_url: e.target.value })} />
      </div>
      <div className="flex items-center gap-3">
        <Btn size="sm" onClick={submit}>Submit for review (500 credits)</Btn>
        {msg && <p className="text-sm" style={{ color: C.danger }}>{msg}</p>}
      </div>
      {rows.length === 0 ? (
        <EmptyState title="Nothing submitted" description="Your evidence rows appear here with review status." />
      ) : (
        rows.map((a) => (
          <div key={a.id} className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border p-3" style={{ borderColor: C.border }}>
            <div>
              <p className="text-sm font-semibold" style={{ color: T.trust }}>{a.college_name} · {a.course_label}</p>
              <p className="text-[11px]" style={{ color: C.faint }}>
                {a.student_mobile} · {a.created_at}
                {a.credit_state && a.credit_state !== 'none' ? ` · ${a.credit_amount} credits ${a.credit_state}` : ''}
              </p>
              {a.status === 'rejected' && a.review_reason ? (
                <p className="text-[11px]" style={{ color: C.danger }}>Reason: {a.review_reason}</p>
              ) : null}
            </div>
            <StudentBadge variant={a.status === 'verified' ? 'success' : a.status === 'rejected' ? 'danger' : 'warning'}>{a.status}</StudentBadge>
          </div>
        ))
      )}
      {hasNextPage ? (
        <Btn size="sm" variant="ghost" disabled={isFetchingNextPage} onClick={() => fetchNextPage()}>
          {isFetchingNextPage ? 'Loading…' : 'Load more'}
        </Btn>
      ) : null}
    </StudentCard>
  );
}
