'use client';

import { useState } from 'react';
import Link from 'next/link';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { api, apiErrorMessage } from '@/lib/api-client';
import { useAuth } from '@/lib/auth-context';
import { useModuleFlags } from '@/lib/use-module-flags';
import { isCareerHubEnabled } from '@/lib/campus-modules';
import { Btn, Card, EmptyState, TInput, TSelect } from '@/components/ui';
import { StatusBadge } from '@/components/ui/status-badge';

type Opportunity = {
  id: string;
  title: string;
  kind: string;
  eligibility: string;
  compensation_status: string;
  compensation_detail: string;
  vacancies: number;
  application_deadline: string;
  selection_terms: string;
  mode: string;
  location: string;
  skills: string[];
};

type CareerRequest = {
  application_id: string;
  stage: string;
  opportunity_title: string;
  location: string;
  mode: string;
  offer_status: string;
  offer_id: string;
  role_title: string;
  compensation: string;
  offer_expires_at: string;
  interviews: string;
  joined_verified: boolean;
};

const SELECT_CLS =
  'min-h-[40px] w-full rounded-xl border border-slate-200 bg-white px-3 text-sm text-[#0F1B3D] sm:min-h-[32px]';

export function StudentCareerHub() {
  const { user } = useAuth();
  const flags = useModuleFlags(true);
  const enabled = isCareerHubEnabled(flags.data);
  const isStudent = user?.role === 'student';
  const qc = useQueryClient();

  const [q, setQ] = useState('');
  const [kind, setKind] = useState('');
  const [mode, setMode] = useState('');
  const [skill, setSkill] = useState('');
  const [applyingId, setApplyingId] = useState('');
  const [resume, setResume] = useState('');
  const [consent, setConsent] = useState(false);
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');

  const opportunities = useQuery({
    queryKey: ['student-career-opportunities', q, kind, mode, skill],
    queryFn: () => {
      const params = new URLSearchParams();
      if (q.trim()) params.set('q', q.trim());
      if (kind) params.set('kind', kind);
      if (mode) params.set('mode', mode);
      if (skill.trim()) params.set('skill', skill.trim());
      const qs = params.toString();
      return api<{ opportunities: Opportunity[] }>(`/student/career/opportunities${qs ? `?${qs}` : ''}`);
    },
    enabled: enabled && isStudent,
  });

  const requests = useQuery({
    queryKey: ['student-career-requests'],
    queryFn: () => api<{ requests: CareerRequest[] }>('/student/career/requests'),
    enabled: enabled && isStudent,
  });

  const refresh = () => {
    void qc.invalidateQueries({ queryKey: ['student-career-requests'] });
    void qc.invalidateQueries({ queryKey: ['student-career-opportunities'] });
  };

  const applyMut = useMutation({
    mutationFn: (v: { id: string; resume_summary: string; consent: boolean }) =>
      api<{ application_id: string; message: string }>(`/student/career/opportunities/${v.id}/apply`, {
        method: 'POST',
        body: JSON.stringify({ resume_summary: v.resume_summary, consent: v.consent }),
      }),
    onSuccess: (res) => {
      setError('');
      setMessage(res.message || 'Application submitted.');
      setApplyingId('');
      setResume('');
      setConsent(false);
      refresh();
    },
    onError: (e) => {
      setMessage('');
      setError(apiErrorMessage(e, 'Could not submit your application.'));
    },
  });

  const respondMut = useMutation({
    mutationFn: (v: { offerId: string; decision: 'accept' | 'decline' }) =>
      api(`/student/career/offers/${v.offerId}/respond`, {
        method: 'POST',
        body: JSON.stringify({ decision: v.decision }),
      }),
    onSuccess: () => {
      setError('');
      setMessage('Your response was recorded.');
      refresh();
    },
    onError: (e) => {
      setMessage('');
      setError(apiErrorMessage(e, 'Could not record your response.'));
    },
  });

  if (flags.isLoading) {
    return (
      <div className="rounded-2xl bg-slate-50 p-5 text-sm text-[#475569]">Loading career hub…</div>
    );
  }

  if (!enabled) {
    return (
      <Card className="space-y-2 p-3.5 sm:p-4 lg:p-5">
        <h2 className="text-xl font-semibold text-[#0F1B3D]">Career Hub is not open yet</h2>
        <p className="text-sm text-[#475569]">
          Verified internships and jobs will appear here once the Career Hub is released.
        </p>
      </Card>
    );
  }

  if (!user) {
    return (
      <Card className="space-y-3 p-3.5 sm:p-4 lg:p-5">
        <h2 className="text-xl font-semibold text-[#0F1B3D]">Sign in to browse opportunities</h2>
        <p className="text-sm text-[#475569]">
          Only signed-in students can apply and receive employer offers.
        </p>
        <Link href="/login" className="inline-flex min-h-[40px] items-center text-sm font-semibold text-[#0052CC]">
          Sign in as a student
        </Link>
      </Card>
    );
  }

  if (!isStudent) {
    return (
      <Card className="space-y-2 p-3.5 sm:p-4 lg:p-5">
        <h2 className="text-xl font-semibold text-[#0F1B3D]">Student account required</h2>
        <p className="text-sm text-[#475569]">
          Career opportunities are available to signed-in student accounts only.
        </p>
      </Card>
    );
  }

  const opps = opportunities.data?.opportunities ?? [];
  const requestRows = requests.data?.requests ?? [];

  return (
    <div className="space-y-5">
      {message && <p className="rounded-xl bg-[#D3F1E3] px-3 py-2 text-sm text-[#0A5C3D]">{message}</p>}
      {error && <p className="rounded-xl border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700">{error}</p>}

      <Card className="space-y-3 p-3.5 sm:p-4 lg:p-5">
        <div>
          <h2 className="text-xl font-semibold text-[#0F1B3D]">Browse opportunities</h2>
          <p className="text-sm text-[#475569]">Published roles from verified employers.</p>
        </div>
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          <label className="space-y-1 text-sm">
            <span className="font-semibold text-[#0F1B3D]">Search</span>
            <TInput placeholder="Title or location" value={q} onChange={(e: any) => setQ(e.target.value)} />
          </label>
          <label className="space-y-1 text-sm">
            <span className="font-semibold text-[#0F1B3D]">Type</span>
            <TSelect className={SELECT_CLS} value={kind} onChange={(e) => setKind(e.target.value)}>
              <option value="">All types</option>
              <option value="internship">Internship</option>
              <option value="job">Job</option>
              <option value="part_time">Part-time</option>
              <option value="volunteer">Volunteer</option>
            </TSelect>
          </label>
          <label className="space-y-1 text-sm">
            <span className="font-semibold text-[#0F1B3D]">Mode</span>
            <TSelect className={SELECT_CLS} value={mode} onChange={(e) => setMode(e.target.value)}>
              <option value="">All modes</option>
              <option value="onsite">Onsite</option>
              <option value="remote">Remote</option>
              <option value="hybrid">Hybrid</option>
            </TSelect>
          </label>
          <label className="space-y-1 text-sm">
            <span className="font-semibold text-[#0F1B3D]">Skill</span>
            <TInput placeholder="e.g. Python" value={skill} onChange={(e: any) => setSkill(e.target.value)} />
          </label>
        </div>
        {opportunities.isLoading ? (
          <p className="text-sm text-[#475569]">Loading opportunities…</p>
        ) : opps.length === 0 ? (
          <EmptyState title="No open opportunities" description="Try clearing the filters or check back later." />
        ) : (
          <div className="space-y-2">
            {opps.map((o) => (
              <div key={o.id} className="space-y-2 rounded-xl bg-slate-50 p-3">
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div className="min-w-0">
                    <p className="text-sm font-semibold text-[#0F1B3D]">{o.title}</p>
                    <p className="text-xs text-[#475569]">
                      {o.kind.replace('_', ' ')} · {o.mode} · {o.location} · closes {o.application_deadline}
                    </p>
                  </div>
                  <StatusBadge status={o.compensation_status} />
                </div>
                <p className="text-sm text-[#475569]">
                  <span className="font-semibold text-[#0F1B3D]">Eligibility:</span> {o.eligibility}
                </p>
                <p className="text-sm text-[#475569]">
                  <span className="font-semibold text-[#0F1B3D]">Compensation:</span> {o.compensation_detail || o.compensation_status}
                </p>
                <p className="text-sm text-[#475569]">
                  <span className="font-semibold text-[#0F1B3D]">Selection:</span> {o.selection_terms}
                </p>
                {o.skills.length > 0 && (
                  <p className="text-xs text-[#475569]">Skills: {o.skills.join(', ')}</p>
                )}
                {applyingId === o.id ? (
                  <div className="space-y-2 rounded-xl bg-white p-3">
                    <label className="block space-y-1 text-sm">
                      <span className="font-semibold text-[#0F1B3D]">Resume summary</span>
                      <textarea
                        className="min-h-[96px] w-full rounded-xl border border-slate-200 px-3 py-2 text-sm text-[#0F1B3D]"
                        placeholder="Summarise your skills and experience (at least 10 characters)"
                        value={resume}
                        onChange={(e) => setResume(e.target.value)}
                      />
                    </label>
                    <label className="flex items-start gap-2 text-sm text-[#475569]">
                      <input
                        type="checkbox"
                        className="mt-0.5 h-5 w-5"
                        checked={consent}
                        onChange={(e) => setConsent(e.target.checked)}
                      />
                      <span>I consent to sharing my application and resume summary with this employer.</span>
                    </label>
                    <div className="flex flex-wrap gap-2">
                      <Btn
                        disabled={applyMut.isPending || !consent || resume.trim().length < 10}
                        onClick={() => applyMut.mutate({ id: o.id, resume_summary: resume, consent })}
                      >
                        Submit application
                      </Btn>
                      <Btn variant="outline" onClick={() => setApplyingId('')}>
                        Cancel
                      </Btn>
                    </div>
                  </div>
                ) : (
                  <Btn size="sm" onClick={() => setApplyingId(o.id)}>
                    Apply
                  </Btn>
                )}
              </div>
            ))}
          </div>
        )}
      </Card>

      <Card className="space-y-3 p-3.5 sm:p-4 lg:p-5">
        <div>
          <h2 className="text-xl font-semibold text-[#0F1B3D]">Career requests</h2>
          <p className="text-sm text-[#475569]">Track interviews and respond to offers.</p>
        </div>
        {requests.isLoading ? (
          <p className="text-sm text-[#475569]">Loading your applications…</p>
        ) : requestRows.length === 0 ? (
          <EmptyState title="No applications yet" description="Apply to an opportunity to see its status here." />
        ) : (
          <div className="space-y-2">
            {requestRows.map((r) => (
              <div key={r.application_id} className="space-y-2 rounded-xl bg-slate-50 p-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="min-w-0">
                    <p className="text-sm font-semibold text-[#0F1B3D]">{r.opportunity_title}</p>
                    <p className="text-xs text-[#475569]">
                      {r.mode} · {r.location}
                    </p>
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    <StatusBadge status={r.stage} />
                    {r.joined_verified && <StatusBadge status="verified" />}
                  </div>
                </div>
                {r.interviews && (
                  <p className="text-sm text-[#475569]">
                    <span className="font-semibold text-[#0F1B3D]">Interview:</span> {r.interviews}
                  </p>
                )}
                {r.offer_status && (
                  <div className="space-y-1 rounded-xl bg-white p-3">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <p className="text-sm font-semibold text-[#0F1B3D]">
                        Offer: {r.role_title} · {r.compensation}
                      </p>
                      <StatusBadge status={r.offer_status} />
                    </div>
                    {r.offer_expires_at && (
                      <p className="text-xs text-[#475569]">Respond by {r.offer_expires_at} IST</p>
                    )}
                    {r.offer_status === 'pending' && r.offer_id && (
                      <div className="flex flex-wrap gap-2 pt-1">
                        <Btn
                          size="sm"
                          disabled={respondMut.isPending}
                          onClick={() => respondMut.mutate({ offerId: r.offer_id, decision: 'accept' })}
                        >
                          Accept offer
                        </Btn>
                        <Btn
                          size="sm"
                          variant="outline"
                          disabled={respondMut.isPending}
                          onClick={() => respondMut.mutate({ offerId: r.offer_id, decision: 'decline' })}
                        >
                          Decline offer
                        </Btn>
                      </div>
                    )}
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
