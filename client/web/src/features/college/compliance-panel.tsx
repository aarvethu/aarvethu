// features/college/compliance-panel.tsx — V4.0 Batch 2 college operations:
// the 13-item compliance checklist, per-course waiting-list counters, the
// college's refund queue and original-certificate return tracking.
'use client';
import { useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { StudentCard } from '@/components/ui/student-card';
import { EmptyState, Btn, TInput, TSelect } from '@/components/ui';
import { StudentBadge, StudentSkeleton } from '@/components/ui/student-feedback';
import { T, C } from '@/lib/tokens';
import { api } from '@/lib/api-client';

export function ComplianceTab() {
  const qc = useQueryClient();
  const { data, isLoading } = useQuery({
    queryKey: ['college-compliance'],
    queryFn: () => api<{ items: any[] }>('/college/compliance'),
  });
  const items = data?.items ?? [];
  const [editing, setEditing] = useState<string | null>(null);
  const [status, setStatus] = useState('submitted');
  const [note, setNote] = useState('');

  const save = async (code: string) => {
    await api(`/college/compliance/${code}`, {
      method: 'PUT',
      body: JSON.stringify({ status, evidence_note: note }),
    });
    setEditing(null);
    await qc.invalidateQueries({ queryKey: ['college-compliance'] });
  };

  if (isLoading) return <StudentSkeleton />;
  return (
    <StudentCard className="space-y-3">
      <h2 className="text-2xl font-semibold" style={{ color: T.trust }}>Compliance centre</h2>
      <p className="text-sm" style={{ color: C.body }}>
        Thirteen statutory documents. Mark each submitted when evidence is on file.
      </p>
      {items.map((i) => (
        <div key={i.code} className="rounded-2xl border p-3" style={{ borderColor: C.border }}>
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <p className="text-sm font-semibold" style={{ color: T.trust }}>{i.label}</p>
              <p className="text-[11px]" style={{ color: C.faint }}>{i.description}</p>
            </div>
            <div className="flex items-center gap-2">
              <StudentBadge
                variant={i.status === 'verified' ? 'success' : i.status === 'rejected' ? 'danger' : i.status === 'submitted' ? 'info' : 'warning'}
              >
                {i.status}
              </StudentBadge>
              <Btn size="sm" variant="outline" onClick={() => { setEditing(i.code); setStatus(i.status); setNote(i.evidence_note); }}>
                Update
              </Btn>
            </div>
          </div>
          {editing === i.code && (
            <div className="mt-2 flex flex-wrap gap-2">
              <TSelect size="sm" value={status} onChange={(e) => setStatus(e.target.value)}>
                <option value="pending">Pending</option>
                <option value="submitted">Submitted</option>
                <option value="verified">Verified</option>
                <option value="rejected">Rejected</option>
              </TSelect>
              <TInput size="sm" value={note} onChange={(e) => setNote(e.target.value)} placeholder="Evidence reference" />
              <Btn size="sm" onClick={() => save(i.code)}>Save</Btn>
            </div>
          )}
        </div>
      ))}
    </StudentCard>
  );
}

export function RefundCentreTab() {
  const { data, isLoading } = useQuery({
    queryKey: ['college-refunds'],
    queryFn: () => api<{ refunds: any[] }>('/college/refunds'),
  });
  const rows = data?.refunds ?? [];
  if (isLoading) return <StudentSkeleton />;
  return (
    <StudentCard className="space-y-3">
      <h2 className="text-2xl font-semibold" style={{ color: T.trust }}>Refund centre</h2>
      {rows.length === 0 ? (
        <EmptyState title="No refund requests" description="Refund requests on your applications appear here." />
      ) : (
        rows.map((r) => (
          <div key={r.id} className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border p-3" style={{ borderColor: C.border }}>
            <div>
              <p className="text-sm font-semibold" style={{ color: T.trust }}>{r.app_number} · ₹{r.amount}</p>
              <p className="text-[11px]" style={{ color: C.faint }}>{r.reason} · {r.created_at}</p>
            </div>
            <StudentBadge variant="info">{r.status}</StudentBadge>
          </div>
        ))
      )}
    </StudentCard>
  );
}

export function WaitingListTab() {
  const qc = useQueryClient();
  const { data, isLoading } = useQuery({
    queryKey: ['college-waiting-list'],
    queryFn: () => api<{ courses: any[] }>('/college/waiting-list'),
  });
  const courses = data?.courses ?? [];
  const [draft, setDraft] = useState<Record<string, string>>({});

  const save = async (courseId: string) => {
    const value = parseInt(draft[courseId] ?? '0', 10);
    if (Number.isNaN(value) || value < 0) return;
    await api(`/college/waiting-list/${courseId}`, {
      method: 'PUT',
      body: JSON.stringify({ waiting_count: value }),
    });
    setDraft((d) => ({ ...d, [courseId]: '' }));
    await qc.invalidateQueries({ queryKey: ['college-waiting-list'] });
  };

  if (isLoading) return <StudentSkeleton />;
  return (
    <StudentCard className="space-y-3">
      <h2 className="text-2xl font-semibold" style={{ color: T.trust }}>Seats waiting list</h2>
      <p className="text-sm" style={{ color: C.body }}>
        Keep the public waiting-list count per course current. Zero hides the badge.
      </p>
      {courses.map((c) => (
        <div key={c.course_id} className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border p-3" style={{ borderColor: C.border }}>
          <p className="text-sm font-semibold" style={{ color: T.trust }}>
            {c.course_label} · {c.waiting_count} waiting
          </p>
          <div className="flex gap-2">
                        <TInput
              size="sm"
              className="w-24"
              inputMode="numeric"
              value={draft[c.course_id] ?? ''}
              onChange={(e) => setDraft((d) => ({ ...d, [c.course_id]: e.target.value }))}
              placeholder={String(c.waiting_count)}
            />
            <Btn size="sm" onClick={() => save(c.course_id)}>Save</Btn>
          </div>
        </div>
      ))}
    </StudentCard>
  );
}

export function CertificateReturnsTab() {
  const qc = useQueryClient();
  const { data, isLoading } = useQuery({
    queryKey: ['college-certificates'],
    queryFn: () => api<{ certificates: any[] }>('/college/certificates'),
  });
  const rows = data?.certificates ?? [];
  const [form, setForm] = useState<Record<string, { status: string; courier_ref: string }>>({});

  const save = async (applicationId: string) => {
    const f = form[applicationId] ?? { status: 'held', courier_ref: '' };
    await api(`/college/certificates/${applicationId}`, {
      method: 'PUT',
      body: JSON.stringify({ status: f.status, courier_ref: f.courier_ref, note: '' }),
    });
    await qc.invalidateQueries({ queryKey: ['college-certificates'] });
  };

  if (isLoading) return <StudentSkeleton />;
  return (
    <StudentCard className="space-y-3">
      <h2 className="text-2xl font-semibold" style={{ color: T.trust }}>Certificate returns</h2>
      <p className="text-sm" style={{ color: C.body }}>
        Track each applicant&apos;s original documents back to the student.
      </p>
      {rows.length === 0 ? (
        <EmptyState title="Nothing to return" description="Mark an application's certificates as held, dispatched or received." />
      ) : (
        rows.map((c) => (
          <div key={c.id} className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border p-3" style={{ borderColor: C.border }}>
            <p className="text-sm font-semibold" style={{ color: T.trust }}>{c.app_number}</p>
            <div className="flex flex-wrap gap-2">
              <TSelect size="sm"
                value={(form[c.application_id]?.status ?? c.status)}
                onChange={(e) => setForm((f) => ({ ...f, [c.application_id]: { status: e.target.value, courier_ref: f[c.application_id]?.courier_ref ?? c.courier_ref } }))}
              >
                <option value="held">Held</option>
                <option value="dispatched">Dispatched</option>
                <option value="received">Received</option>
              </TSelect>
                            <TInput
                size="sm"
                value={form[c.application_id]?.courier_ref ?? c.courier_ref}
                onChange={(e) => setForm((f) => ({ ...f, [c.application_id]: { status: f[c.application_id]?.status ?? c.status, courier_ref: e.target.value } }))}
                placeholder="Courier ref"
              />
              <Btn size="sm" onClick={() => save(c.application_id)}>Save</Btn>
            </div>
          </div>
        ))
      )}
    </StudentCard>
  );
}
