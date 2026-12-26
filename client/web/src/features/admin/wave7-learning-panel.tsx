'use client';

import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { api, apiErrorMessage } from '@/lib/api-client';
import { Btn, Card, EmptyState } from '@/components/ui';
import { StatusBadge } from '@/components/ui/status-badge';

type Partner = {
  partner_email: string;
  org_name: string;
  status: string;
  registration_evidence: string;
  authority_evidence: string;
  issuer_evidence: string;
  claims_issuer: boolean;
};

type Course = {
  id: string;
  partner_email: string;
  programme: string;
  batch: string;
  mode: string;
  final_fee_minor: number;
  version: number;
  status: string;
  certificate_available: boolean;
};

type Offer = {
  id: string;
  partner_email: string;
  programme: string;
  eligibility: string;
  final_price_minor: number;
  claim_limit: number;
  claimed_count: number;
  expires_at: string;
  status: string;
};

const inr = (minor: number) => `₹${(minor / 100).toLocaleString('en-IN')}`;

export function AdminLearningModerationPanel() {
  const qc = useQueryClient();
  const [error, setError] = useState('');

  const partners = useQuery({
    queryKey: ['admin-learning-partners'],
    queryFn: () => api<{ partners: Partner[] }>('/admin/learning/partners'),
  });
  const courses = useQuery({
    queryKey: ['admin-learning-courses'],
    queryFn: () => api<{ courses: Course[] }>('/admin/learning/courses'),
  });
  const offers = useQuery({
    queryKey: ['admin-learning-offers'],
    queryFn: () => api<{ offers: Offer[] }>('/admin/learning/offers'),
  });

  const partnerMut = useMutation({
    mutationFn: ({ email, decision }: { email: string; decision: 'approve' | 'reject' }) =>
      api(`/admin/learning/partners/${encodeURIComponent(email)}/status`, {
        method: 'POST',
        body: JSON.stringify({ decision }),
      }),
    onSuccess: () => {
      setError('');
      void qc.invalidateQueries({ queryKey: ['admin-learning-partners'] });
    },
    onError: (e) => setError(apiErrorMessage(e, 'Could not update the partner status.')),
  });

  const courseMut = useMutation({
    mutationFn: ({ id, decision }: { id: string; decision: 'approve' | 'reject' }) =>
      api(`/admin/learning/courses/${id}/moderate`, {
        method: 'POST',
        body: JSON.stringify({ decision }),
      }),
    onSuccess: () => {
      setError('');
      void qc.invalidateQueries({ queryKey: ['admin-learning-courses'] });
    },
    onError: (e) => setError(apiErrorMessage(e, 'Could not moderate the course.')),
  });

  const offerMut = useMutation({
    mutationFn: ({ id, decision }: { id: string; decision: 'approve' | 'reject' }) =>
      api(`/admin/learning/offers/${id}/moderate`, {
        method: 'POST',
        body: JSON.stringify({ decision }),
      }),
    onSuccess: () => {
      setError('');
      void qc.invalidateQueries({ queryKey: ['admin-learning-offers'] });
    },
    onError: (e) => setError(apiErrorMessage(e, 'Could not moderate the offer.')),
  });

  const partnerRows = partners.data?.partners ?? [];
  const courseRows = courses.data?.courses ?? [];
  const offerRows = offers.data?.offers ?? [];

  return (
    <div className="space-y-5">
      {error && <p className="rounded-xl border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700">{error}</p>}

      <Card className="space-y-3 p-3.5 sm:p-4 lg:p-5">
        <h2 className="text-xl font-semibold text-[#0F1B3D]">Learning partner verification</h2>
        {partnerRows.length === 0 ? (
          <EmptyState title="No learning partners yet" description="Provider verification requests appear here." />
        ) : (
          <div className="space-y-2">
            {partnerRows.map((p) => (
              <div key={p.partner_email} className="space-y-2 rounded-xl bg-slate-50 p-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="min-w-0">
                    <p className="text-sm font-semibold text-[#0F1B3D]">{p.org_name}</p>
                    <p className="break-all text-xs text-[#475569]">{p.partner_email}</p>
                  </div>
                  <StatusBadge status={p.status} />
                </div>
                <p className="text-xs text-[#475569]">
                  Registration: {p.registration_evidence || '—'} · Authority: {p.authority_evidence || '—'} ·
                  Certificate issuer claim: {p.claims_issuer ? p.issuer_evidence || 'not supplied' : 'no'}
                </p>
                {p.status === 'pending_review' && (
                  <div className="flex flex-wrap gap-2">
                    <Btn
                      size="sm"
                      disabled={partnerMut.isPending}
                      onClick={() => partnerMut.mutate({ email: p.partner_email, decision: 'approve' })}
                    >
                      Approve
                    </Btn>
                    <Btn
                      size="sm"
                      tone="danger" variant="outline"
                      disabled={partnerMut.isPending}
                      onClick={() => partnerMut.mutate({ email: p.partner_email, decision: 'reject' })}
                    >
                      Reject
                    </Btn>
                  </div>
                )}
              </div>
            ))}
          </div>
        )}
      </Card>

      <Card className="space-y-3 p-3.5 sm:p-4 lg:p-5">
        <h2 className="text-xl font-semibold text-[#0F1B3D]">Course moderation</h2>
        {courseRows.length === 0 ? (
          <EmptyState title="No courses yet" description="Submitted course versions appear here." />
        ) : (
          <div className="space-y-2">
            {courseRows.map((c) => (
              <div key={c.id} className="space-y-2 rounded-xl bg-slate-50 p-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="min-w-0">
                    <p className="text-sm font-semibold text-[#0F1B3D]">
                      {c.programme} · {c.batch}
                    </p>
                    <p className="break-all text-xs text-[#475569]">
                      {c.partner_email} · {c.mode} · {inr(c.final_fee_minor)} · v{c.version}
                      {c.certificate_available ? ' · certificate' : ''}
                    </p>
                  </div>
                  <StatusBadge status={c.status} />
                </div>
                {c.status === 'pending_moderation' && (
                  <div className="flex flex-wrap gap-2">
                    <Btn
                      size="sm"
                      disabled={courseMut.isPending}
                      onClick={() => courseMut.mutate({ id: c.id, decision: 'approve' })}
                    >
                      Publish
                    </Btn>
                    <Btn
                      size="sm"
                      tone="danger" variant="outline"
                      disabled={courseMut.isPending}
                      onClick={() => courseMut.mutate({ id: c.id, decision: 'reject' })}
                    >
                      Reject
                    </Btn>
                  </div>
                )}
              </div>
            ))}
          </div>
        )}
      </Card>

      <Card className="space-y-3 p-3.5 sm:p-4 lg:p-5">
        <h2 className="text-xl font-semibold text-[#0F1B3D]">Offer moderation</h2>
        {offerRows.length === 0 ? (
          <EmptyState title="No offers yet" description="Submitted offers appear here before public display." />
        ) : (
          <div className="space-y-2">
            {offerRows.map((o) => (
              <div key={o.id} className="space-y-2 rounded-xl bg-slate-50 p-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="min-w-0">
                    <p className="text-sm font-semibold text-[#0F1B3D]">{o.programme}</p>
                    <p className="break-all text-xs text-[#475569]">
                      {o.partner_email} · {o.eligibility} · {inr(o.final_price_minor)} · {o.claimed_count}/
                      {o.claim_limit} claimed · until {o.expires_at}
                    </p>
                  </div>
                  <StatusBadge status={o.status} />
                </div>
                {o.status === 'pending_moderation' && (
                  <div className="flex flex-wrap gap-2">
                    <Btn
                      size="sm"
                      disabled={offerMut.isPending}
                      onClick={() => offerMut.mutate({ id: o.id, decision: 'approve' })}
                    >
                      Publish
                    </Btn>
                    <Btn
                      size="sm"
                      tone="danger" variant="outline"
                      disabled={offerMut.isPending}
                      onClick={() => offerMut.mutate({ id: o.id, decision: 'reject' })}
                    >
                      Reject
                    </Btn>
                  </div>
                )}
              </div>
            ))}
          </div>
        )}
      </Card>
    </div>
  );
}
