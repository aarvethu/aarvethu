'use client';

import { useState } from 'react';
import Link from 'next/link';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { api, apiErrorMessage } from '@/lib/api-client';
import { useAuth } from '@/lib/auth-context';
import { useModuleFlags } from '@/lib/use-module-flags';
import { isLearningHubEnabled, isStudentBenefitsEnabled } from '@/lib/campus-modules';
import { Btn, Card, EmptyState, TInput } from '@/components/ui';
import { StatusBadge } from '@/components/ui/status-badge';

type Course = {
  id: string;
  partner_org: string;
  programme: string;
  syllabus: string;
  batch: string;
  eligibility: string;
  mode: string;
  fee_minor: number;
  discount_minor: number;
  final_fee_minor: number;
  certificate_available: boolean;
  certificate_issuer: string;
  refund_terms: string;
  version: number;
};

type StudentRequest = {
  enrolments: Array<{
    id: string;
    programme: string;
    partner_org: string;
    kind: string;
    status: string;
    access_info: string;
    invoice_event: boolean;
    certificate_ref: string;
    offers: string[];
  }>;
  claims: Array<{
    claim_token: string;
    programme: string;
    partner_org: string;
    final_price_minor: number;
    expires_at: string;
    terms: string;
  }>;
};

type Benefit = {
  offer_id: string;
  course_id: string;
  programme: string;
  partner_org: string;
  eligibility: string;
  final_price_minor: number;
  remaining: number;
  expires_at: string;
  already_claimed: boolean;
};

const SELECT_CLS =
  'min-h-[40px] w-full rounded-xl border border-slate-200 bg-white px-3 text-sm text-[#0F1B3D] sm:min-h-[32px]';
const inr = (minor: number) => `₹${(minor / 100).toLocaleString('en-IN')}`;

export function StudentLearningHub() {
  const { user } = useAuth();
  const flags = useModuleFlags(true);
  const enabled = isLearningHubEnabled(flags.data);
  const isStudent = user?.role === 'student';
  const qc = useQueryClient();

  const [q, setQ] = useState('');
  const [mode, setMode] = useState('');
  const [maxFee, setMaxFee] = useState('');
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');
  const [enquiryCourse, setEnquiryCourse] = useState('');
  const [enquiryMessage, setEnquiryMessage] = useState('');
  const [enquiryConsent, setEnquiryConsent] = useState(false);

  const ok = (text: string) => {
    setError('');
    setMessage(text);
  };
  const fail = (e: unknown, fallback: string) => {
    setMessage('');
    setError(apiErrorMessage(e, fallback));
  };

  const courses = useQuery({
    queryKey: ['student-learning-courses', q, mode, maxFee],
    queryFn: () => {
      const params = new URLSearchParams();
      if (q.trim()) params.set('q', q.trim());
      if (mode) params.set('mode', mode);
      if (maxFee.trim()) params.set('max_fee_minor', String(Math.round(Number(maxFee) * 100)));
      const qs = params.toString();
      return api<{ courses: Course[] }>(`/student/learning/courses${qs ? `?${qs}` : ''}`);
    },
    enabled: enabled && isStudent,
  });

  const requests = useQuery({
    queryKey: ['student-learning-requests'],
    queryFn: () => api<StudentRequest>('/student/learning/requests'),
    enabled: enabled && isStudent,
  });

  const enrolMut = useMutation({
    mutationFn: (courseId: string) =>
      api<{ message: string }>(`/student/learning/courses/${courseId}/enrol`, {
        method: 'POST',
        body: JSON.stringify({}),
      }),
    onSuccess: (res) => {
      ok(res.message || 'Enrolment request submitted.');
      void qc.invalidateQueries({ queryKey: ['student-learning-requests'] });
    },
    onError: (e) => fail(e, 'Could not submit the enrolment request.'),
  });

  const enquiryMut = useMutation({
    mutationFn: () =>
      api<{ reference: string }>(`/student/learning/courses/${enquiryCourse}/enquiry`, {
        method: 'POST',
        body: JSON.stringify({ message: enquiryMessage, consent: enquiryConsent }),
      }),
    onSuccess: (res) => {
      ok(`Enquiry sent. Your reference is ${res.reference}.`);
      setEnquiryCourse('');
      setEnquiryMessage('');
      setEnquiryConsent(false);
    },
    onError: (e) => fail(e, 'Could not send the enquiry.'),
  });

  if (flags.isLoading) {
    return <div className="rounded-2xl bg-slate-50 p-5 text-sm text-[#475569]">Loading learning hub…</div>;
  }
  if (!enabled) {
    return (
      <div className="rounded-2xl bg-slate-50 p-5 text-sm text-[#475569]">
        The learning hub is not open yet.
      </div>
    );
  }
  if (!user) {
    return (
      <Card className="space-y-2 p-3.5 sm:p-4 lg:p-5">
        <h2 className="text-xl font-semibold text-[#0F1B3D]">Sign in to explore programmes</h2>
        <p className="text-sm text-[#475569]">Sign in with your student account to browse and enrol.</p>
        <Link href="/login" className="inline-flex min-h-[40px] items-center text-sm font-semibold text-[#0052CC] sm:min-h-[32px]">
          Sign in
        </Link>
      </Card>
    );
  }
  if (!isStudent) {
    return (
      <Card className="space-y-2 p-3.5 sm:p-4 lg:p-5">
        <h2 className="text-xl font-semibold text-[#0F1B3D]">Student account required</h2>
        <p className="text-sm text-[#475569]">Only student accounts can browse and enrol in programmes.</p>
      </Card>
    );
  }

  const rows = courses.data?.courses ?? [];
  const reqs = requests.data;

  return (
    <div className="space-y-4">
      {message && <p className="rounded-xl bg-[#D3F1E3] px-3 py-2 text-sm text-[#0A5C3D]">{message}</p>}
      {error && <p className="rounded-xl border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700">{error}</p>}

      <Card className="space-y-3 p-3.5 sm:p-4 lg:p-5">
        <h2 className="text-xl font-semibold text-[#0F1B3D]">Browse programmes</h2>
        <div className="grid gap-2 sm:grid-cols-3">
          <TInput placeholder="Search programme or provider" value={q} onChange={(e) => setQ(e.target.value)} />
          <select className={SELECT_CLS} value={mode} onChange={(e) => setMode(e.target.value)}>
            <option value="">Any mode</option>
            <option value="online">Online</option>
            <option value="classroom">Classroom</option>
            <option value="hybrid">Hybrid</option>
          </select>
          <input
            type="number"
            min={0}
            placeholder="Max fee (₹)"
            className={SELECT_CLS}
            value={maxFee}
            onChange={(e) => setMaxFee(e.target.value)}
          />
        </div>
        {courses.isError && (
          <p className="rounded-xl border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700">
            {apiErrorMessage(courses.error, 'Could not load courses.')}
          </p>
        )}
        {rows.length === 0 && !courses.isLoading ? (
          <EmptyState title="No programmes yet" description="Published programmes will appear here." />
        ) : (
          <div className="grid gap-3 sm:grid-cols-2">
            {rows.map((c) => (
              <div key={c.id} className="flex h-full flex-col rounded-xl bg-slate-50 p-3">
                <div className="flex items-start justify-between gap-2">
                  <p className="text-sm font-semibold text-[#0F1B3D]">{c.programme}</p>
                  <span className="shrink-0 text-sm font-semibold text-[#0F1B3D]">{inr(c.final_fee_minor)}</span>
                </div>
                <p className="text-xs text-[#475569]">
                  {c.partner_org} · {c.batch} · {c.mode}
                </p>
                <p className="mt-2 line-clamp-3 text-sm text-[#475569]">{c.syllabus}</p>
                {c.eligibility && <p className="mt-1 text-xs text-[#475569]">Eligibility: {c.eligibility}</p>}
                {c.refund_terms && <p className="mt-1 text-xs text-[#475569]">Refunds: {c.refund_terms}</p>}
                {c.certificate_available && (
                  <p className="mt-1 text-xs text-[#0A5C3D]">Certificate available from {c.certificate_issuer}</p>
                )}
                <div className="mt-auto flex flex-wrap items-center gap-2 pt-3">
                  <Btn size="sm" disabled={enrolMut.isPending} onClick={() => enrolMut.mutate(c.id)}>
                    Request enrolment
                  </Btn>
                  <Btn
                    size="sm"
                    variant="outline"
                    onClick={() => {
                      setEnquiryCourse(c.id);
                      setEnquiryMessage('');
                    }}
                  >
                    Ask a question
                  </Btn>
                </div>
              </div>
            ))}
          </div>
        )}
      </Card>

      {enquiryCourse && (
        <Card className="space-y-3 p-3.5 sm:p-4 lg:p-5">
          <h2 className="text-xl font-semibold text-[#0F1B3D]">Ask the provider</h2>
          <textarea
            className="min-h-[80px] w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm text-[#0F1B3D]"
            placeholder="Your question about this programme"
            value={enquiryMessage}
            onChange={(e) => setEnquiryMessage(e.target.value)}
          />
          <label className="flex items-center gap-2 text-sm text-[#0F1B3D]">
            <input
              type="checkbox"
              className="h-5 w-5"
              checked={enquiryConsent}
              onChange={(e) => setEnquiryConsent(e.target.checked)}
            />
            <span>I consent to the provider contacting me about this enquiry.</span>
          </label>
          <div className="flex flex-wrap gap-2">
            <Btn size="sm" disabled={enquiryMut.isPending} onClick={() => enquiryMut.mutate()}>
              Send enquiry
            </Btn>
            <Btn size="sm" variant="outline" onClick={() => setEnquiryCourse('')}>
              Cancel
            </Btn>
          </div>
        </Card>
      )}

      <Card className="space-y-3 p-3.5 sm:p-4 lg:p-5">
        <h2 className="text-xl font-semibold text-[#0F1B3D]">Your learning requests</h2>
        {requests.isError && (
          <p className="rounded-xl border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700">
            {apiErrorMessage(requests.error, 'Could not load your requests.')}
          </p>
        )}
        {(reqs?.enrolments.length ?? 0) === 0 && (reqs?.claims.length ?? 0) === 0 && !requests.isLoading ? (
          <EmptyState title="No requests yet" description="Enrolments and claimed offers will appear here." />
        ) : (
          <div className="space-y-2">
            {reqs?.enrolments.map((en) => (
              <div key={en.id} className="space-y-1 rounded-xl bg-slate-50 p-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <p className="text-sm font-semibold text-[#0F1B3D]">
                    {en.programme} · {en.partner_org}
                  </p>
                  <StatusBadge status={en.status} />
                </div>
                {en.access_info && <p className="text-sm text-[#475569]">{en.access_info}</p>}
                {en.certificate_ref && (
                  <p className="text-sm text-[#0F1B3D]">
                    Certificate: <span className="font-mono text-xs">{en.certificate_ref}</span> ·{' '}
                    <Link href="/verify" className="font-semibold text-[#0052CC]">
                      Verify
                    </Link>
                  </p>
                )}
                {en.offers.length > 0 && (
                  <p className="text-xs text-[#475569]">Applied offer: {en.offers.join(', ')}</p>
                )}
              </div>
            ))}
            {reqs?.claims.map((cl) => (
              <div key={cl.claim_token} className="space-y-1 rounded-xl bg-slate-50 p-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <p className="text-sm font-semibold text-[#0F1B3D]">
                    {cl.programme} · {cl.partner_org}
                  </p>
                  <StatusBadge status="claimed" label="Offer claimed" />
                </div>
                <p className="text-sm text-[#475569]">
                  {inr(cl.final_price_minor)} · Claim token{' '}
                  <span className="font-mono text-xs text-[#0F1B3D]">{cl.claim_token}</span>
                </p>
                <p className="text-xs text-[#475569]">Valid until {cl.expires_at}</p>
              </div>
            ))}
          </div>
        )}
      </Card>
    </div>
  );
}

export function StudentBenefitsPanel() {
  const { user } = useAuth();
  const flags = useModuleFlags(true);
  const enabled = isStudentBenefitsEnabled(flags.data);
  const isStudent = user?.role === 'student';
  const qc = useQueryClient();
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');

  const benefits = useQuery({
    queryKey: ['student-benefits'],
    queryFn: () => api<{ benefits: Benefit[] }>('/student/benefits'),
    enabled: enabled && isStudent,
  });

  const claimMut = useMutation({
    mutationFn: (offerId: string) =>
      api<{ claim_token: string }>(`/student/benefits/offers/${offerId}/claim`, {
        method: 'POST',
        body: JSON.stringify({}),
      }),
    onSuccess: (res) => {
      setError('');
      setMessage(`Benefit claimed. Claim token ${res.claim_token}.`);
      void qc.invalidateQueries({ queryKey: ['student-benefits'] });
    },
    onError: (e) => {
      setMessage('');
      setError(apiErrorMessage(e, 'Could not claim this benefit.'));
    },
  });

  if (flags.isLoading) {
    return <div className="rounded-2xl bg-slate-50 p-5 text-sm text-[#475569]">Loading student benefits…</div>;
  }
  if (!enabled) {
    return (
      <div className="rounded-2xl bg-slate-50 p-5 text-sm text-[#475569]">
        Student benefits are not open yet.
      </div>
    );
  }
  if (!user || !isStudent) {
    return (
      <Card className="space-y-2 p-3.5 sm:p-4 lg:p-5">
        <h2 className="text-xl font-semibold text-[#0F1B3D]">Sign in as a student to view benefits</h2>
        <p className="text-sm text-[#475569]">Verified student members can claim listed offers.</p>
      </Card>
    );
  }

  const rows = benefits.data?.benefits ?? [];
  return (
    <Card className="space-y-3 p-3.5 sm:p-4 lg:p-5">
      <h2 className="text-xl font-semibold text-[#0F1B3D]">Student benefits</h2>
      {message && <p className="rounded-xl bg-[#D3F1E3] px-3 py-2 text-sm text-[#0A5C3D]">{message}</p>}
      {error && <p className="rounded-xl border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700">{error}</p>}
      {benefits.isError && (
        <p className="rounded-xl border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700">
          {apiErrorMessage(benefits.error, 'Could not load benefits.')}
        </p>
      )}
      {rows.length === 0 && !benefits.isLoading ? (
        <EmptyState title="No benefits available" description="Open offers for verified students appear here." />
      ) : (
        <div className="space-y-2">
          {rows.map((b) => (
            <div key={b.offer_id} className="flex flex-wrap items-center justify-between gap-2 rounded-xl bg-slate-50 p-3">
              <div className="min-w-0">
                <p className="text-sm font-semibold text-[#0F1B3D]">{b.programme}</p>
                <p className="text-xs text-[#475569]">
                  {b.partner_org} · {b.eligibility} · {inr(b.final_price_minor)} · {b.remaining} left · until{' '}
                  {b.expires_at}
                </p>
              </div>
              {b.already_claimed ? (
                <StatusBadge status="claimed" label="Already claimed" />
              ) : (
                <Btn size="sm" disabled={claimMut.isPending} onClick={() => claimMut.mutate(b.offer_id)}>
                  Claim benefit
                </Btn>
              )}
            </div>
          ))}
        </div>
      )}
    </Card>
  );
}
