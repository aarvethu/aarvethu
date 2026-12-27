'use client';
// features/student/grievances.tsx — Academic Grievance (Dec 31 Second
// Dashboard). Strictly separate from engagement.support_tickets: raises a
// grievance, allows one proof attachment up to 5 MB (PDF/JPG/PNG) while open,
// and shows the support resolution trail.
import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Btn, TInput, TSelect } from '@/components/ui';
import { I } from '@/components/ui/icons';
import { StudentCard } from '@/components/ui/student-card';
import { StudentPageShell } from '@/components/ui/student-page-shell';
import { StudentBadge, StudentSkeleton } from '@/components/ui/student-feedback';
import { useRoleGate } from '@/components/need-login';
import { C, T } from '@/lib/tokens';
import { api } from '@/lib/api-client';
import {
  ESCALATION_DESTINATIONS,
  ESCALATION_LABELS,
  type EscalationDestination,
  canEscalate,
  canReopen,
  escalationPreviewPath,
  reopenReasonError,
} from '@/lib/grievance-flow';

type GrievanceRow = {
  id: string;
  college_id: string;
  subject: string;
  body: string;
  status: string;
  has_attachment: boolean;
  attachment_mime?: string;
  attachment_size_bytes?: number;
  resolution_note: string;
  created_at: string;
  updated_at: string;
  resolved_at: string;
};

const STATUS_TONE: Record<string, 'info' | 'warning' | 'success'> = {
  open: 'info',
  under_review: 'warning',
  escalated: 'warning',
  resolved: 'success',
  closed: 'success',
};

// Student controls for the escalate + reopen flows (Slice 6): preview first,
// then confirm the request; reopen needs a written reason after resolution.
function GrievanceEscalateAndReopen({ id, status }: { id: string; status: string }) {
  const qc = useQueryClient();
  const [destination, setDestination] = useState<EscalationDestination>('mediation');
  const [preview, setPreview] = useState<{ guidance: string } | null>(null);
  const [confirming, setConfirming] = useState(false);
  const [reason, setReason] = useState('');
  const [reopenConfirm, setReopenConfirm] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');

  const previewMutation = useMutation({
    mutationFn: () =>
      api<{ allowed: boolean; guidance: string }>(escalationPreviewPath(id, destination)),
    onSuccess: (data) => {
      setError('');
      setPreview({ guidance: data.guidance });
      setConfirming(true);
    },
    onError: (e: Error) => {
      setPreview(null);
      setConfirming(false);
      setError(
        e.message ||
          'Government forwarding is not enabled. Use the official portal guidance or ask Support for a referral.',
      );
    },
  });

  const escalate = useMutation({
    mutationFn: () =>
      api<{ id: string }>(`/student/academic-grievances/${id}/escalate`, {
        method: 'POST',
        body: JSON.stringify({ destination }),
      }),
    onSuccess: () => {
      setError('');
      setNotice(`Escalation requested via ${ESCALATION_LABELS[destination]}.`);
      setConfirming(false);
      void qc.invalidateQueries({ queryKey: ['academic-grievances'] });
    },
    onError: (e: Error) => setError(e.message || 'Could not request escalation.'),
  });

  const reopen = useMutation({
    mutationFn: () =>
      api<{ id: string; status: string }>(`/student/academic-grievances/${id}/reopen`, {
        method: 'POST',
        body: JSON.stringify({ reason: reason.trim() }),
      }),
    onSuccess: () => {
      setError('');
      setReason('');
      setReopenConfirm(false);
      setNotice('Grievance reopened for review.');
      void qc.invalidateQueries({ queryKey: ['academic-grievances'] });
    },
    onError: (e: Error) => setError(e.message || 'Could not reopen the grievance.'),
  });

  const reasonError = reopenReasonError(reason);

  return (
    <div className="space-y-2 border-t pt-2" style={{ borderColor: C.border }}>
      {error && <p className="rounded-2xl border border-red-200 bg-red-50 p-3 text-sm text-red-700">{error}</p>}
      {notice && (
        <p className="rounded-2xl bg-lumina-muted/50 p-3 text-sm" style={{ color: C.body }}>{notice}</p>
      )}
      {canEscalate(status) && (
        <div className="space-y-2">
          <div className="flex flex-wrap items-center gap-2">
            <TSelect
              value={destination}
              onChange={(e) => {
                setDestination(e.target.value as EscalationDestination);
                setPreview(null);
                setConfirming(false);
              }}
              aria-label="Escalation destination"
              className="rounded-xl border bg-white px-3 py-2 text-sm"
              style={{ borderColor: C.border, color: T.trust }}
            >
              {ESCALATION_DESTINATIONS.map((d) => (
                <option key={d} value={d}>{ESCALATION_LABELS[d]}</option>
              ))}
            </TSelect>
            <Btn
              size="sm"
              variant="ghost"
              disabled={previewMutation.isPending}
              onClick={() => previewMutation.mutate()}
            >
              {previewMutation.isPending ? 'Checking…' : 'Preview escalation'}
            </Btn>
          </div>
          {preview && (
            <p className="rounded-2xl bg-lumina-muted/50 p-3 text-sm" style={{ color: C.body }}>
              {preview.guidance}
            </p>
          )}
          {confirming && (
            <div className="flex flex-wrap items-center gap-2">
              <Btn size="sm" disabled={escalate.isPending} onClick={() => escalate.mutate()}>
                {escalate.isPending ? 'Requesting…' : 'Confirm escalation request'}
              </Btn>
              <Btn size="sm" variant="ghost" onClick={() => setConfirming(false)}>Cancel</Btn>
            </div>
          )}
        </div>
      )}
      {canReopen(status) && (
        <div className="space-y-2">
          <textarea
            value={reason}
            onChange={(e) => {
              setReason(e.target.value);
              setReopenConfirm(false);
            }}
            placeholder="Why are you reopening? (10–2000 characters)"
            rows={2}
            maxLength={2000}
            aria-label="Reopen reason"
            className="w-full rounded-xl border bg-white p-3 text-sm outline-none"
            style={{ borderColor: C.border, color: T.trust }}
          />
          {reason.trim().length > 0 && reasonError && (
            <p className="text-xs text-red-700">{reasonError}</p>
          )}
          {reopenConfirm ? (
            <div className="flex flex-wrap items-center gap-2">
              <Btn size="sm" disabled={reopen.isPending || !!reasonError} onClick={() => reopen.mutate()}>
                {reopen.isPending ? 'Reopening…' : 'Confirm reopen'}
              </Btn>
              <Btn size="sm" variant="ghost" onClick={() => setReopenConfirm(false)}>Cancel</Btn>
            </div>
          ) : (
            <Btn
              size="sm"
              variant="ghost"
              disabled={!!reasonError}
              onClick={() => setReopenConfirm(true)}
            >
              Reopen grievance
            </Btn>
          )}
        </div>
      )}
    </div>
  );
}

const MAX_ATTACHMENT = 5 * 1024 * 1024;
const ALLOWED_MIME = ['application/pdf', 'image/jpeg', 'image/png'];

export function GrievanceTracker() {
  const gate = useRoleGate('student');
  const qc = useQueryClient();
  const [subject, setSubject] = useState('');
  const [body, setBody] = useState('');
  const [error, setError] = useState('');
  const [fileError, setFileError] = useState('');

  const list = useQuery({
    queryKey: ['academic-grievances'],
    queryFn: () => api<{ items: GrievanceRow[] }>('/student/academic-grievances'),
    enabled: gate.ready,
  });

  const create = useMutation({
    mutationFn: () =>
      api<{ id: string; status: string }>('/student/academic-grievances', {
        method: 'POST',
        body: JSON.stringify({ subject: subject.trim(), body: body.trim() }),
      }),
    onSuccess: () => {
      setSubject('');
      setBody('');
      setError('');
      void qc.invalidateQueries({ queryKey: ['academic-grievances'] });
    },
    onError: (e: Error) => setError(e.message || 'Could not submit the grievance.'),
  });

  const upload = useMutation({
    mutationFn: async ({ id, file }: { id: string; file: File }) => {
      const form = new FormData();
      form.append('attachment', file);
      return api(`/student/academic-grievances/${id}/attachment`, { method: 'POST', body: form });
    },
    onSuccess: () => {
      setFileError('');
      void qc.invalidateQueries({ queryKey: ['academic-grievances'] });
    },
    onError: (e: Error) => setFileError(e.message || 'Upload failed.'),
  });

  const openAttachment = async (id: string) => {
    try {
      const { url } = await api<{ url: string }>(`/student/academic-grievances/${id}/attachment-url`);
      window.open(url, '_blank', 'noopener,noreferrer');
    } catch (e) {
      setFileError(e instanceof Error ? e.message : 'Could not open the attachment.');
    }
  };

  if (!gate.ready) return gate.gateNode;
  const rows = list.data?.items ?? [];

  const pickFile = (id: string, file: File | null) => {
    if (!file) return;
    if (file.size > MAX_ATTACHMENT) {
      setFileError('Attachment must be at most 5 MB.');
      return;
    }
    if (!ALLOWED_MIME.includes(file.type)) {
      setFileError('Attachment must be a PDF, JPG or PNG file.');
      return;
    }
    upload.mutate({ id, file });
  };

  return (
    <StudentPageShell>
      <div className="mb-4 flex items-center gap-2">
        <span className="rounded-xl bg-lumina-muted p-2" style={{ color: T.trust }}>
          <I.Scale size={20} />
        </span>
        <div>
          <h1 className="type-h1" style={{ color: T.trust }}>Academic Grievance</h1>
          <p className="text-sm" style={{ color: C.body }}>
            Raise an academic grievance with your college. Support tickets are handled separately.
          </p>
        </div>
      </div>

      <StudentCard className="space-y-3">
        <h2 className="text-sm font-bold uppercase tracking-wide" style={{ color: C.faint }}>New grievance</h2>
        <TInput
          value={subject}
          onChange={(e) => setSubject(e.target.value)}
          placeholder="Subject (3–200 characters)"
          maxLength={200}
          aria-label="Grievance subject"
        />
        <textarea
          value={body}
          onChange={(e) => setBody(e.target.value)}
          placeholder="Describe the issue (10–4000 characters)"
          maxLength={4000}
          rows={4}
          aria-label="Grievance description"
          className="w-full rounded-xl border bg-white p-3 text-sm outline-none"
          style={{ borderColor: C.border, color: T.trust }}
        />
        {error && <p className="rounded-2xl border border-red-200 bg-red-50 p-3 text-sm text-red-700">{error}</p>}
        <Btn
          disabled={create.isPending || subject.trim().length < 3 || body.trim().length < 10}
          onClick={() => create.mutate()}
        >
          {create.isPending ? 'Submitting…' : 'Submit grievance'}
        </Btn>
      </StudentCard>

      <div className="mt-4 space-y-3">
        {fileError && (
          <p className="rounded-2xl border border-red-200 bg-red-50 p-3 text-sm text-red-700">{fileError}</p>
        )}
        {list.isLoading ? (
          <StudentSkeleton className="h-28 rounded-[32px]" />
        ) : rows.length === 0 ? (
          <StudentCard>
            <p className="text-sm" style={{ color: C.body }}>You have not raised any academic grievances.</p>
          </StudentCard>
        ) : (
          rows.map((g) => (
            <StudentCard key={g.id} className="space-y-2">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <p className="text-sm font-semibold" style={{ color: T.trust }}>{g.subject}</p>
                <StudentBadge variant={STATUS_TONE[g.status] ?? 'info'}>{g.status}</StudentBadge>
              </div>
              <p className="whitespace-pre-line text-sm" style={{ color: C.body }}>{g.body}</p>
              {g.resolution_note && (
                <p className="rounded-2xl bg-lumina-muted/50 p-3 text-sm" style={{ color: C.body }}>
                  <span className="font-semibold" style={{ color: T.trust }}>Resolution: </span>
                  {g.resolution_note}
                </p>
              )}
              <p className="text-[11px]" style={{ color: C.faint }}>
                Raised {g.created_at}
                {g.resolved_at ? ` · Closed ${g.resolved_at}` : ''}
              </p>
              <div className="flex flex-wrap items-center gap-2">
                {g.has_attachment ? (
                  <Btn size="sm" variant="ghost" onClick={() => openAttachment(g.id)}>
                    View attachment
                  </Btn>
                ) : null}
                {(g.status === 'open' || g.status === 'under_review') && (
                  <label className="cursor-pointer text-sm font-medium" style={{ color: T.trust }}>
                    <span className="underline">
                      {g.has_attachment ? 'Replace attachment' : 'Attach proof (max 5 MB)'}
                    </span>
                    <input
                      type="file"
                      className="sr-only"
                      accept="application/pdf,image/jpeg,image/png"
                      onChange={(e) => {
                        pickFile(g.id, e.target.files?.[0] ?? null);
                        e.currentTarget.value = '';
                      }}
                    />
                  </label>
                )}
              </div>
              <GrievanceEscalateAndReopen id={g.id} status={g.status} />
            </StudentCard>
          ))
        )}
      </div>
    </StudentPageShell>
  );
}
