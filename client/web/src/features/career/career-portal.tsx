'use client';

import { useEffect, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { api, apiErrorMessage } from '@/lib/api-client';
import { useAuth } from '@/lib/auth-context';
import { Btn, Card, EmptyState, TInput, TSelect } from '@/components/ui';
import { StatusBadge } from '@/components/ui/status-badge';

type Profile = {
  company_name: string;
  enterprise_evidence: string;
  authority_evidence: string;
  mandate_evidence: string;
  status: string;
} | null;

type Opportunity = {
  id: string;
  title: string;
  kind: string;
  status: string;
  mode: string;
  location: string;
  vacancies: number;
  application_deadline: string;
};

type Application = {
  id: string;
  stage: string;
  consent: boolean;
  resume_summary: string;
  opportunity_title: string;
  created_at: string;
  offer_id: string;
  offer_status: string;
  offer_role_title: string;
  joined_verified: boolean;
};

const SELECT_CLS =
  'min-h-[40px] w-full rounded-xl border border-slate-200 bg-white px-3 text-sm text-[#0F1B3D] sm:min-h-[32px]';
const INPUT_CLS =
  'min-h-[40px] w-full rounded-xl border border-slate-200 bg-white px-3 text-sm text-[#0F1B3D] sm:min-h-[32px]';

function labelText(kind: string) {
  return kind.replace('_', ' ');
}

export function CareerPortal() {
  const { user } = useAuth();
  const isCareer = (user?.role as string | undefined) === 'career';
  const qc = useQueryClient();
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');

  const profile = useQuery({
    queryKey: ['career-profile'],
    queryFn: () => api<{ profile: Profile }>('/career/profile'),
    enabled: isCareer,
  });
  const opportunities = useQuery({
    queryKey: ['career-opportunities'],
    queryFn: () => api<{ opportunities: Opportunity[] }>('/career/opportunities'),
    enabled: isCareer,
  });
  const applications = useQuery({
    queryKey: ['career-applications'],
    queryFn: () => api<{ applications: Application[] }>('/career/applications'),
    enabled: isCareer,
  });

  const [kyc, setKyc] = useState({
    company_name: '',
    enterprise_evidence: '',
    authority_evidence: '',
    mandate_evidence: '',
  });
  useEffect(() => {
    const p = profile.data?.profile;
    if (p) {
      setKyc({
        company_name: p.company_name,
        enterprise_evidence: p.enterprise_evidence,
        authority_evidence: p.authority_evidence,
        mandate_evidence: p.mandate_evidence,
      });
    }
  }, [profile.data]);

  const [opp, setOpp] = useState({
    title: '',
    kind: 'internship',
    eligibility: '',
    compensation_status: 'unpaid',
    compensation_detail: '',
    vacancies: '1',
    application_deadline: '',
    selection_terms: '',
    mode: 'onsite',
    location: '',
    skills: '',
  });

  const ok = (text: string) => {
    setError('');
    setMessage(text);
  };
  const fail = (e: unknown, fallback: string) => {
    setMessage('');
    setError(apiErrorMessage(e, fallback));
  };

  const saveKyc = useMutation({
    mutationFn: () => api('/career/profile', { method: 'PUT', body: JSON.stringify(kyc) }),
    onSuccess: () => {
      ok('Verification details submitted.');
      void qc.invalidateQueries({ queryKey: ['career-profile'] });
    },
    onError: (e) => fail(e, 'Could not submit verification details.'),
  });

  const createOpp = useMutation({
    mutationFn: () =>
      api('/career/opportunities', {
        method: 'POST',
        body: JSON.stringify({
          title: opp.title,
          kind: opp.kind,
          eligibility: opp.eligibility,
          compensation_status: opp.compensation_status,
          compensation_detail: opp.compensation_detail,
          vacancies: Number(opp.vacancies),
          application_deadline: opp.application_deadline,
          selection_terms: opp.selection_terms,
          mode: opp.mode,
          location: opp.location,
          skills: opp.skills
            .split(',')
            .map((s) => s.trim())
            .filter(Boolean),
        }),
      }),
    onSuccess: () => {
      ok('Opportunity submitted for moderation.');
      setOpp({ ...opp, title: '', eligibility: '', location: '', selection_terms: '', skills: '' });
      void qc.invalidateQueries({ queryKey: ['career-opportunities'] });
    },
    onError: (e) => fail(e, 'Could not submit the opportunity.'),
  });

  const decide = useMutation({
    mutationFn: (v: { id: string; decision: 'shortlist' | 'reject' }) =>
      api(`/career/applications/${v.id}/shortlist`, {
        method: 'POST',
        body: JSON.stringify({ decision: v.decision, note: '' }),
      }),
    onSuccess: () => {
      ok('Applicant updated.');
      void qc.invalidateQueries({ queryKey: ['career-applications'] });
    },
    onError: (e) => fail(e, 'Could not update the applicant.'),
  });

  const [interviewFor, setInterviewFor] = useState('');
  const [interview, setInterview] = useState({ when: '', mode: 'video', venue: '' });
  const scheduleInterview = useMutation({
    mutationFn: (id: string) =>
      api(`/career/applications/${id}/interviews`, {
        method: 'POST',
        body: JSON.stringify({
          scheduled_at: interview.when ? new Date(interview.when).toISOString() : '',
          mode: interview.mode,
          venue_or_link: interview.venue,
        }),
      }),
    onSuccess: () => {
      ok('Interview scheduled.');
      setInterviewFor('');
      setInterview({ when: '', mode: 'video', venue: '' });
      void qc.invalidateQueries({ queryKey: ['career-applications'] });
    },
    onError: (e) => fail(e, 'Could not schedule the interview.'),
  });

  const [offerFor, setOfferFor] = useState('');
  const [offer, setOffer] = useState({ role_title: '', compensation: '', start_date: '', expires_at: '' });
  const sendOffer = useMutation({
    mutationFn: (id: string) =>
      api(`/career/applications/${id}/offers`, {
        method: 'POST',
        body: JSON.stringify({
          role_title: offer.role_title,
          compensation: offer.compensation,
          start_date: offer.start_date,
          expires_at: offer.expires_at ? new Date(offer.expires_at).toISOString() : '',
        }),
      }),
    onSuccess: () => {
      ok('Offer sent.');
      setOfferFor('');
      setOffer({ role_title: '', compensation: '', start_date: '', expires_at: '' });
      void qc.invalidateQueries({ queryKey: ['career-applications'] });
    },
    onError: (e) => fail(e, 'Could not send the offer.'),
  });

  const [joinFor, setJoinFor] = useState('');
  const [joinEvidence, setJoinEvidence] = useState('');
  const verifyJoining = useMutation({
    mutationFn: (offerId: string) =>
      api(`/career/offers/${offerId}/joining`, {
        method: 'POST',
        body: JSON.stringify({ evidence: joinEvidence }),
      }),
    onSuccess: () => {
      ok('Joining verified.');
      setJoinFor('');
      setJoinEvidence('');
      void qc.invalidateQueries({ queryKey: ['career-applications'] });
    },
    onError: (e) => fail(e, 'Could not verify joining.'),
  });

  if (!user) {
    return (
      <Card className="p-3.5 sm:p-4 lg:p-5">
        <h2 className="text-xl font-semibold text-[#0F1B3D]">Career partner sign-in required</h2>
        <p className="mt-1 text-sm text-[#475569]">
          Sign in with a verified career partner account to manage opportunities and applicants.
        </p>
      </Card>
    );
  }

  if (!isCareer) {
    return (
      <Card className="p-3.5 sm:p-4 lg:p-5">
        <h2 className="text-xl font-semibold text-[#0F1B3D]">Career partner account required</h2>
        <p className="mt-1 text-sm text-[#475569]">This portal is available to career partner accounts only.</p>
      </Card>
    );
  }

  const p = profile.data?.profile ?? null;
  const opps = opportunities.data?.opportunities ?? [];
  const apps = applications.data?.applications ?? [];

  return (
    <div className="mx-auto w-full max-w-3xl space-y-5">
      {message && <p className="rounded-xl bg-[#D3F1E3] px-3 py-2 text-sm text-[#0A5C3D]">{message}</p>}
      {error && <p className="rounded-xl border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700">{error}</p>}

      <Card className="space-y-3 p-3.5 sm:p-4 lg:p-5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="text-xl font-semibold text-[#0F1B3D]">Verification</h2>
            <p className="text-sm text-[#475569]">Submit company and authority evidence for review.</p>
          </div>
          {p && <StatusBadge status={p.status} />}
        </div>
        {p && p.status !== 'pending_review' && p.status !== 'rejected' && (
          <p className="rounded-xl bg-[#D3F1E3] px-3 py-2 text-sm text-[#0A5C3D]">
            {p.company_name} is verified and can publish opportunities.
          </p>
        )}
        {p && p.status === 'pending_review' && (
          <p className="rounded-xl bg-[#FFEDB0] px-3 py-2 text-sm text-[#0F1B3D]">
            {p.company_name} · Pending review by the AARVETHU team.
          </p>
        )}
        {p && p.status === 'rejected' && (
          <p className="rounded-xl bg-[#FEE2E2] px-3 py-2 text-sm text-[#991B1B]">
            {p.company_name} · Verification was declined. Update the evidence and submit again.
          </p>
        )}
        <div className="grid gap-3 sm:grid-cols-2">
          <label className="space-y-1 text-sm">
            <span className="font-semibold text-[#0F1B3D]">Company name</span>
            <TInput value={kyc.company_name} onChange={(e: any) => setKyc({ ...kyc, company_name: e.target.value })} />
          </label>
          <label className="space-y-1 text-sm">
            <span className="font-semibold text-[#0F1B3D]">Enterprise evidence</span>
            <TInput
              value={kyc.enterprise_evidence}
              onChange={(e: any) => setKyc({ ...kyc, enterprise_evidence: e.target.value })}
            />
          </label>
          <label className="space-y-1 text-sm">
            <span className="font-semibold text-[#0F1B3D]">Authority evidence</span>
            <TInput
              value={kyc.authority_evidence}
              onChange={(e: any) => setKyc({ ...kyc, authority_evidence: e.target.value })}
            />
          </label>
          <label className="space-y-1 text-sm">
            <span className="font-semibold text-[#0F1B3D]">Mandate evidence</span>
            <TInput
              value={kyc.mandate_evidence}
              onChange={(e: any) => setKyc({ ...kyc, mandate_evidence: e.target.value })}
            />
          </label>
        </div>
        <Btn disabled={saveKyc.isPending} onClick={() => saveKyc.mutate()}>
          Submit for verification
        </Btn>
      </Card>

      <Card className="space-y-3 p-3.5 sm:p-4 lg:p-5">
        <div>
          <h2 className="text-xl font-semibold text-[#0F1B3D]">Opportunities</h2>
          <p className="text-sm text-[#475569]">
            Post an internship or job. No recruitment fee is charged to students.
          </p>
        </div>
        <div className="grid gap-3 sm:grid-cols-2">
          <label className="space-y-1 text-sm">
            <span className="font-semibold text-[#0F1B3D]">Title</span>
            <TInput value={opp.title} onChange={(e: any) => setOpp({ ...opp, title: e.target.value })} />
          </label>
          <label className="space-y-1 text-sm">
            <span className="font-semibold text-[#0F1B3D]">Type</span>
            <TSelect className={SELECT_CLS} value={opp.kind} onChange={(e) => setOpp({ ...opp, kind: e.target.value })}>
              <option value="internship">Internship</option>
              <option value="job">Job</option>
              <option value="part_time">Part-time</option>
              <option value="volunteer">Volunteer</option>
            </TSelect>
          </label>
          <label className="space-y-1 text-sm">
            <span className="font-semibold text-[#0F1B3D]">Eligibility</span>
            <TInput value={opp.eligibility} onChange={(e: any) => setOpp({ ...opp, eligibility: e.target.value })} />
          </label>
          <label className="space-y-1 text-sm">
            <span className="font-semibold text-[#0F1B3D]">Compensation</span>
            <TSelect
              className={SELECT_CLS}
              value={opp.compensation_status}
              onChange={(e) => setOpp({ ...opp, compensation_status: e.target.value })}
            >
              <option value="paid">Paid</option>
              <option value="stipend">Stipend</option>
              <option value="unpaid">Unpaid</option>
            </TSelect>
          </label>
          <label className="space-y-1 text-sm">
            <span className="font-semibold text-[#0F1B3D]">Compensation detail</span>
            <TInput
              value={opp.compensation_detail}
              onChange={(e: any) => setOpp({ ...opp, compensation_detail: e.target.value })}
            />
          </label>
          <label className="space-y-1 text-sm">
            <span className="font-semibold text-[#0F1B3D]">Vacancies</span>
            <TInput
              type="number"
              min={1}
              max={1000}
              value={opp.vacancies}
              onChange={(e: any) => setOpp({ ...opp, vacancies: e.target.value })}
            />
          </label>
          <label className="space-y-1 text-sm">
            <span className="font-semibold text-[#0F1B3D]">Application deadline</span>
            <input
              type="date"
              className={INPUT_CLS}
              value={opp.application_deadline}
              onChange={(e) => setOpp({ ...opp, application_deadline: e.target.value })}
            />
          </label>
          <label className="space-y-1 text-sm">
            <span className="font-semibold text-[#0F1B3D]">Mode</span>
            <TSelect className={SELECT_CLS} value={opp.mode} onChange={(e) => setOpp({ ...opp, mode: e.target.value })}>
              <option value="onsite">Onsite</option>
              <option value="remote">Remote</option>
              <option value="hybrid">Hybrid</option>
            </TSelect>
          </label>
          <label className="space-y-1 text-sm">
            <span className="font-semibold text-[#0F1B3D]">Location</span>
            <TInput value={opp.location} onChange={(e: any) => setOpp({ ...opp, location: e.target.value })} />
          </label>
          <label className="space-y-1 text-sm">
            <span className="font-semibold text-[#0F1B3D]">Skills</span>
            <TInput
              placeholder="Comma separated"
              value={opp.skills}
              onChange={(e: any) => setOpp({ ...opp, skills: e.target.value })}
            />
          </label>
          <label className="space-y-1 text-sm sm:col-span-2">
            <span className="font-semibold text-[#0F1B3D]">Selection terms</span>
            <TInput
              value={opp.selection_terms}
              onChange={(e: any) => setOpp({ ...opp, selection_terms: e.target.value })}
            />
          </label>
        </div>
        <p className="text-xs text-[#475569]">Recruitment fee: not charged to students.</p>
        <Btn disabled={createOpp.isPending} onClick={() => createOpp.mutate()}>
          Submit opportunity
        </Btn>
        {opportunities.isLoading ? (
          <p className="text-sm text-[#475569]">Loading opportunities…</p>
        ) : opps.length === 0 ? (
          <EmptyState title="No opportunities yet" description="Submitted roles appear here with their moderation status." />
        ) : (
          <div className="space-y-2">
            {opps.map((o) => (
              <div key={o.id} className="flex flex-wrap items-center justify-between gap-2 rounded-xl bg-slate-50 p-3">
                <div className="min-w-0">
                  <p className="truncate text-sm font-semibold text-[#0F1B3D]">{o.title}</p>
                  <p className="truncate text-xs text-[#475569]">
                    {labelText(o.kind)} · {o.mode} · {o.location} · {o.vacancies} vacancies · closes{' '}
                    {o.application_deadline}
                  </p>
                </div>
                <StatusBadge status={o.status} />
              </div>
            ))}
          </div>
        )}
      </Card>

      <Card className="space-y-3 p-3.5 sm:p-4 lg:p-5">
        <div>
          <h2 className="text-xl font-semibold text-[#0F1B3D]">Applicants</h2>
          <p className="text-sm text-[#475569]">Shortlist, interview, send offers and verify joining.</p>
        </div>
        {applications.isLoading ? (
          <p className="text-sm text-[#475569]">Loading applicants…</p>
        ) : apps.length === 0 ? (
          <EmptyState title="No applicants yet" description="Student applications appear here once submitted." />
        ) : (
          <div className="space-y-2">
            {apps.map((a) => (
              <div key={a.id} className="space-y-2 rounded-xl bg-slate-50 p-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="min-w-0">
                    <p className="truncate text-sm font-semibold text-[#0F1B3D]">{a.opportunity_title}</p>
                    <p className="text-xs text-[#475569]">
                      {a.created_at} · consent {a.consent ? 'given' : 'missing'}
                    </p>
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    <StatusBadge status={a.stage} />
                    {a.joined_verified && <StatusBadge status="verified" />}
                  </div>
                </div>
                <p className="text-sm text-[#475569]">{a.resume_summary}</p>
                {a.stage === 'submitted' && (
                  <div className="flex flex-wrap gap-2">
                    <Btn
                      size="sm"
                      disabled={decide.isPending}
                      onClick={() => decide.mutate({ id: a.id, decision: 'shortlist' })}
                    >
                      Shortlist
                    </Btn>
                    <Btn
                      size="sm"
                      variant="outline"
                      disabled={decide.isPending}
                      onClick={() => decide.mutate({ id: a.id, decision: 'reject' })}
                    >
                      Reject
                    </Btn>
                  </div>
                )}
                {a.stage !== 'submitted' && !a.offer_id && (
                  <div className="flex flex-wrap gap-2">
                    {interviewFor === a.id ? (
                      <div className="w-full space-y-2 rounded-xl bg-white p-3">
                        <div className="grid gap-2 sm:grid-cols-3">
                          <label className="space-y-1 text-sm">
                            <span className="font-semibold text-[#0F1B3D]">Interview time</span>
                            <input
                              type="datetime-local"
                              className={INPUT_CLS}
                              value={interview.when}
                              onChange={(e) => setInterview({ ...interview, when: e.target.value })}
                            />
                          </label>
                          <label className="space-y-1 text-sm">
                            <span className="font-semibold text-[#0F1B3D]">Mode</span>
                            <TSelect
                              className={SELECT_CLS}
                              value={interview.mode}
                              onChange={(e) => setInterview({ ...interview, mode: e.target.value })}
                            >
                              <option value="video">Video</option>
                              <option value="phone">Phone</option>
                              <option value="onsite">Onsite</option>
                            </TSelect>
                          </label>
                          <label className="space-y-1 text-sm">
                            <span className="font-semibold text-[#0F1B3D]">Venue or link</span>
                            <input
                              className={INPUT_CLS}
                              value={interview.venue}
                              onChange={(e) => setInterview({ ...interview, venue: e.target.value })}
                            />
                          </label>
                        </div>
                        <div className="flex flex-wrap gap-2">
                          <Btn
                            size="sm"
                            disabled={scheduleInterview.isPending}
                            onClick={() => scheduleInterview.mutate(a.id)}
                          >
                            Schedule interview
                          </Btn>
                          <Btn size="sm" variant="outline" onClick={() => setInterviewFor('')}>
                            Cancel
                          </Btn>
                        </div>
                      </div>
                    ) : (
                      <Btn size="sm" variant="outline" onClick={() => setInterviewFor(a.id)}>
                        Schedule interview
                      </Btn>
                    )}
                    {offerFor === a.id ? (
                      <div className="w-full space-y-2 rounded-xl bg-white p-3">
                        <div className="grid gap-2 sm:grid-cols-2">
                          <label className="space-y-1 text-sm">
                            <span className="font-semibold text-[#0F1B3D]">Role title</span>
                            <input
                              className={INPUT_CLS}
                              value={offer.role_title}
                              onChange={(e) => setOffer({ ...offer, role_title: e.target.value })}
                            />
                          </label>
                          <label className="space-y-1 text-sm">
                            <span className="font-semibold text-[#0F1B3D]">Compensation</span>
                            <input
                              className={INPUT_CLS}
                              value={offer.compensation}
                              onChange={(e) => setOffer({ ...offer, compensation: e.target.value })}
                            />
                          </label>
                          <label className="space-y-1 text-sm">
                            <span className="font-semibold text-[#0F1B3D]">Start date</span>
                            <input
                              type="date"
                              className={INPUT_CLS}
                              value={offer.start_date}
                              onChange={(e) => setOffer({ ...offer, start_date: e.target.value })}
                            />
                          </label>
                          <label className="space-y-1 text-sm">
                            <span className="font-semibold text-[#0F1B3D]">Offer expiry</span>
                            <input
                              type="datetime-local"
                              className={INPUT_CLS}
                              value={offer.expires_at}
                              onChange={(e) => setOffer({ ...offer, expires_at: e.target.value })}
                            />
                          </label>
                        </div>
                        <div className="flex flex-wrap gap-2">
                          <Btn size="sm" disabled={sendOffer.isPending} onClick={() => sendOffer.mutate(a.id)}>
                            Send offer
                          </Btn>
                          <Btn size="sm" variant="outline" onClick={() => setOfferFor('')}>
                            Cancel
                          </Btn>
                        </div>
                      </div>
                    ) : (
                      <Btn size="sm" variant="outline" onClick={() => setOfferFor(a.id)}>
                        Send offer
                      </Btn>
                    )}
                  </div>
                )}
                {a.offer_id && (
                  <div className="space-y-2 rounded-xl bg-white p-3">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <p className="text-sm font-semibold text-[#0F1B3D]">
                        {a.offer_status === 'pending' ? 'Offer sent' : 'Offer'} · {a.offer_role_title} ·{' '}
                        {a.offer_status}
                      </p>
                      <StatusBadge status={a.offer_status} />
                    </div>
                    {a.offer_status === 'accepted' && !a.joined_verified && (
                      <div className="space-y-2">
                        {joinFor === a.offer_id ? (
                          <>
                            <label className="block space-y-1 text-sm">
                              <span className="font-semibold text-[#0F1B3D]">Joining evidence</span>
                              <input
                                className={INPUT_CLS}
                                value={joinEvidence}
                                onChange={(e) => setJoinEvidence(e.target.value)}
                              />
                            </label>
                            <div className="flex flex-wrap gap-2">
                              <Btn
                                size="sm"
                                disabled={verifyJoining.isPending}
                                onClick={() => verifyJoining.mutate(a.offer_id)}
                              >
                                Verify joining
                              </Btn>
                              <Btn size="sm" variant="outline" onClick={() => setJoinFor('')}>
                                Cancel
                              </Btn>
                            </div>
                          </>
                        ) : (
                          <Btn size="sm" variant="outline" onClick={() => setJoinFor(a.offer_id)}>
                            Verify joining
                          </Btn>
                        )}
                      </div>
                    )}
                    {a.joined_verified && <p className="text-sm text-[#0A5C3D]">Joining verified.</p>}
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
