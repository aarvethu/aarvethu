// partner-requests-panel.tsx — Super Admin "Partner Requests" tab
// (system.partner_requests, migration 080; user-directed 2026-10-13).
//
// Inbound partner interest from the public /partner hub (guide / learning /
// career lightweight forms; the college track uses real registration). This is
// the intake queue — the Landing Page tab manages the published partner rails.
// Lumina primitives only (StudentCard, Btn, Modal, StudentBadge, StudentSkeleton,
// EmptyState).
'use client';

import { useState } from 'react';
import { Btn, EmptyState, Modal, TSelect, InfoButton, TInput } from '@/components/ui';
import { I } from '@/components/ui/icons';
import { StudentSkeleton } from '@/components/ui/student-feedback';
import { StudentCard } from '@/components/ui/student-card';
import { StatusBadge } from '@/components/ui/status-badge';
import { useToast } from '@/lib/toast-context';
import { ADMIN_HELP } from './help-content';
import {
  useAdminPartnerRequests,
  useDecidePartnerRequest,
  useRequestPartnerCorrection,
  useResendPartnerInvite,
  type AdminPartnerRequest,
  type PartnerRequestStatus,
} from './hooks';

const KIND_LABEL: Record<string, string> = {
  guide: 'Student Guide',
  college: 'College Partner',
  learning: 'Learning Partner',
  career: 'Career Partner',
};

const STATUS_LABEL: Record<PartnerRequestStatus, string> = {
  pending: 'Pending',
  contacted: 'Contacted',
  approved: 'Approved',
  rejected: 'Rejected',
  correction_requested: 'Correction requested',
};

const OPEN_STATUSES: PartnerRequestStatus[] = ['pending', 'contacted'];

export function PartnerRequestsPanel() {
  const [kind, setKind] = useState('');
  const [status, setStatus] = useState('');
  const [detail, setDetail] = useState<AdminPartnerRequest | null>(null);
  const [correctionFor, setCorrectionFor] = useState<AdminPartnerRequest | null>(null);
  const [correctionNote, setCorrectionNote] = useState('');
  const { data, isLoading, error, refetch } = useAdminPartnerRequests({ kind, status });
  const decide = useDecidePartnerRequest();
  const correct = useRequestPartnerCorrection();
  const resend = useResendPartnerInvite();
  const { notify } = useToast();

  function resendFor(req: AdminPartnerRequest) {
    resend.mutate(req.id, {
      onSuccess: (res) => notify(`New invitation queued for ${res.invite.email} (attempt ${res.invite.delivery_attempts}); previous link expired.`),
      onError: (e) => notify(e instanceof Error ? e.message : 'Could not resend the invitation.'),
    });
  }

  function submitCorrection() {
    if (!correctionFor) return;
    const note = correctionNote.trim();
    if (!note) return notify('Enter what the partner should correct.');
    correct.mutate(
      { id: correctionFor.id, note },
      {
        onSuccess: () => {
          notify('Correction requested. Applicant gets a private correction link.');
          setCorrectionFor(null);
          setCorrectionNote('');
        },
        onError: (e) => notify(e instanceof Error ? e.message : 'Could not request a correction.'),
      },
    );
  }

  const requests = data?.requests ?? [];

  if (error) {
    return (
      <EmptyState
        title="Unable to load partner requests"
        description="Please retry in a moment."
        icon={<I.Alert size={28} />}
        action={
          <Btn
            onClick={() => { void refetch(); }}
            disabled={isLoading}
          >
            Retry
          </Btn>
        }
      />
    );
  }

  function setStatusFor(req: AdminPartnerRequest, next: PartnerRequestStatus) {
    decide.mutate(
      { id: req.id, status: next },
      {
        onSuccess: () => {
          notify(`Marked ${KIND_LABEL[req.kind] ?? req.kind} request as ${STATUS_LABEL[next].toLowerCase()}.`);
          setDetail((d) => (d && d.id === req.id ? { ...d, status: next } : d));
        },
        onError: (e) => notify(e instanceof Error ? e.message : 'Could not update the request.'),
      },
    );
  }

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center gap-3">
        <div className="flex items-center gap-1">
          <h2 className="text-sm font-bold">Partner Requests</h2>
          <InfoButton entry={ADMIN_HELP['admin.partner-requests']} />
        </div>
        <div className="ml-auto flex flex-wrap items-center gap-2">
          <TSelect value={kind} onChange={(e) => setKind(e.target.value)} className="!w-auto !text-xs">
            <option value="">All tracks</option>
            <option value="guide">Student Guide</option>
            <option value="college">College Partner</option>
            <option value="learning">Learning Partner</option>
            <option value="career">Career Partner</option>
          </TSelect>
          <TSelect value={status} onChange={(e) => setStatus(e.target.value)} className="!w-auto !text-xs">
            <option value="">All statuses</option>
            <option value="pending">Pending</option>
            <option value="contacted">Contacted</option>
            <option value="approved">Approved</option>
            <option value="rejected">Rejected</option>
            <option value="correction_requested">Correction requested</option>
          </TSelect>
          <InfoButton entry={ADMIN_HELP['requests.filters']} />
        </div>
      </div>

      {isLoading ? (
        <div className="space-y-3">
          {[0, 1, 2].map((i) => <StudentSkeleton key={i} className="h-24 w-full" />)}
        </div>
      ) : requests.length === 0 ? (
        <EmptyState
          title="No partner requests yet"
          description="Interest submitted through the public /partner hub appears here."
          icon={<I.Clipboard size={28} />}
        />
      ) : (
        <div className="space-y-3">
          {requests.map((req) => (
            <StudentCard key={req.id} className="p-4">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <p className="text-sm font-semibold text-lumina-foreground">{req.name}</p>
                    <StatusBadge status="info" label={KIND_LABEL[req.kind] ?? req.kind} />
                    <StatusBadge status={req.status} label={STATUS_LABEL[req.status]} />
                  </div>
                  <p className="mt-1 text-xs text-lumina-muted-foreground">
                    {req.email}
                    {req.phone ? ` · ${req.phone}` : ''}
                    {req.org ? ` · ${req.org}` : ''}
                  </p>
                  {req.message && (
                    <p className="mt-1 line-clamp-2 text-xs text-lumina-muted-foreground">{req.message}</p>
                  )}
                </div>
                <div className="flex items-center gap-1.5">
                  <Btn variant="outline" className="!text-xs !py-1.5" onClick={() => setDetail(req)}>
                    View
                  </Btn>
                  {req.status !== 'approved' && (
                    <Btn className="!text-xs !py-1.5" disabled={decide.isPending} onClick={() => setStatusFor(req, 'approved')}>
                      Approve
                    </Btn>
                  )}
                  {req.status !== 'rejected' && (
                    <Btn variant="outline" tone="danger" className="!text-xs !py-1.5" disabled={decide.isPending} onClick={() => setStatusFor(req, 'rejected')}>
                      Reject
                    </Btn>
                  )}
                  {OPEN_STATUSES.includes(req.status) && (
                    <Btn variant="outline" className="min-h-[40px] sm:min-h-[32px] !text-xs" onClick={() => { setCorrectionFor(req); setCorrectionNote(''); }}>
                      Request correction
                    </Btn>
                  )}
                  {req.status === 'approved' && (
                    <Btn variant="outline" className="min-h-[40px] sm:min-h-[32px] !text-xs" disabled={resend.isPending} onClick={() => resendFor(req)}>
                      Resend invite
                    </Btn>
                  )}
                </div>
              </div>
            </StudentCard>
          ))}
        </div>
      )}

      <Modal open={!!detail} onClose={() => setDetail(null)} title="Partner request" wide>
        {detail && (
          <div className="space-y-4 text-sm">
            <div className="flex flex-wrap items-center gap-2">
              <StatusBadge status="info" label={KIND_LABEL[detail.kind] ?? detail.kind} />
              <StatusBadge status={detail.status} label={STATUS_LABEL[detail.status]} />
            </div>
            <div className="grid gap-2 text-xs md:grid-cols-2">
              <p><b>Name: </b>{detail.name}</p>
              <p><b>Email: </b>{detail.email}</p>
              <p><b>Phone: </b>{detail.phone || '—'}</p>
              <p><b>Organisation: </b>{detail.org || '—'}</p>
              <p><b>Website: </b>{detail.website || '—'}</p>
              <p><b>Received: </b>{new Date(detail.created_at).toLocaleString()}</p>
            </div>
            {detail.message && (
              <div className="rounded-2xl border border-lumina-border bg-lumina-card p-3 text-xs text-lumina-muted-foreground">
                {detail.message}
              </div>
            )}
            <div className="flex flex-wrap justify-end gap-2 border-t pt-3" style={{ borderColor: 'var(--lumina-border)' }}>
              <Btn variant="outline" disabled={decide.isPending || detail.status === 'contacted'} onClick={() => setStatusFor(detail, 'contacted')}>
                Mark contacted
              </Btn>
              <Btn disabled={decide.isPending || detail.status === 'approved'} onClick={() => setStatusFor(detail, 'approved')}>
                Approve
              </Btn>
              <Btn variant="outline" tone="danger" disabled={decide.isPending || detail.status === 'rejected'} onClick={() => setStatusFor(detail, 'rejected')}>
                Reject
              </Btn>
              {OPEN_STATUSES.includes(detail.status) && (
                <Btn variant="outline" className="min-h-[40px] sm:min-h-[32px]" onClick={() => { setCorrectionFor(detail); setCorrectionNote(''); }}>
                  Request correction
                </Btn>
              )}
              {detail.status === 'approved' && (
                <Btn variant="outline" className="min-h-[40px] sm:min-h-[32px]" disabled={resend.isPending} onClick={() => resendFor(detail)}>
                  Resend invite
                </Btn>
              )}
            </div>
          </div>
        )}
      </Modal>

      <Modal open={!!correctionFor} onClose={() => setCorrectionFor(null)} title="Request partner corrections">
        <div className="space-y-3 text-sm">
          <p className="text-xs" style={{ color: '#5C6579' }}>
            The applicant receives a private correction link. Access stays closed until they resubmit.
          </p>
          <textarea
            value={correctionNote}
            onChange={(e) => setCorrectionNote(e.target.value)}
            maxLength={1000}
            placeholder="Fields to correct (required)"
            className="w-full min-h-[96px] rounded-xl border border-slate-200 p-3 text-sm"
          />
          <div className="flex justify-end gap-2">
            <Btn variant="outline" onClick={() => setCorrectionFor(null)}>Cancel</Btn>
            <Btn disabled={correct.isPending} onClick={submitCorrection}>
              {correct.isPending ? 'Sending…' : 'Request correction'}
            </Btn>
          </div>
        </div>
      </Modal>
    </div>
  );
}