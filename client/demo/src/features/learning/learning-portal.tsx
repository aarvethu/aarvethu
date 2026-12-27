'use client';

import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { api, apiErrorMessage } from '@/lib/api-client';
import { useAuth } from '@/lib/auth-context';
import { Btn, Card, EmptyState, TInput, TSelect } from '@/components/ui';
import { StatusBadge } from '@/components/ui/status-badge';

type Profile = {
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
  programme: string;
  batch: string;
  mode: string;
  fee_minor: number;
  discount_minor: number;
  final_fee_minor: number;
  version: number;
  status: string;
  certificate_available: boolean;
};

type Offer = {
  id: string;
  course_id: string;
  programme: string;
  price_minor: number;
  discount_minor: number;
  final_price_minor: number;
  claim_limit: number;
  claimed_count: number;
  expires_at: string;
  status: string;
};

type Enrolment = {
  id: string;
  course_id: string;
  programme: string;
  student_email: string;
  kind: string;
  payment_ref: string;
  status: string;
  payment_verified: boolean;
  access_info: string;
  invoice_event: boolean;
  certificate_ref: string;
  created_at: string;
};

type Enquiry = {
  id: string;
  reference: string;
  programme: string;
  student_email: string;
  message: string;
  status: string;
  created_at: string;
};

const TABS = ['Verification', 'Courses', 'Offers', 'Enrolments', 'Enquiries'] as const;
type Tab = (typeof TABS)[number];

const FIELD_CLS =
  'min-h-[40px] w-full rounded-xl border border-slate-200 bg-white px-3 text-sm text-[#0F1B3D] sm:min-h-[32px]';

const inr = (minor: number) => `₹${(minor / 100).toLocaleString('en-IN')}`;

export function LearningPortal() {
  const { user } = useAuth();
  const qc = useQueryClient();
  const [tab, setTab] = useState<Tab>('Verification');
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');

  // Verification form
  const [orgName, setOrgName] = useState('');
  const [regEvidence, setRegEvidence] = useState('');
  const [authEvidence, setAuthEvidence] = useState('');
  const [issuerEvidence, setIssuerEvidence] = useState('');
  const [claimsIssuer, setClaimsIssuer] = useState(false);

  // Course form
  const [programme, setProgramme] = useState('');
  const [syllabus, setSyllabus] = useState('');
  const [batch, setBatch] = useState('');
  const [eligibility, setEligibility] = useState('');
  const [mode, setMode] = useState('online');
  const [fee, setFee] = useState('');
  const [discount, setDiscount] = useState('');
  const [certAvail, setCertAvail] = useState(false);
  const [certIssuer, setCertIssuer] = useState('');
  const [refundTerms, setRefundTerms] = useState('');

  // Offer form
  const [offerCourse, setOfferCourse] = useState('');
  const [offerEligibility, setOfferEligibility] = useState('');
  const [offerPrice, setOfferPrice] = useState('');
  const [offerDiscount, setOfferDiscount] = useState('');
  const [claimLimit, setClaimLimit] = useState('');
  const [expiresAt, setExpiresAt] = useState('');

  // Enrolment actions
  const [verifyId, setVerifyId] = useState('');
  const [verifyKind, setVerifyKind] = useState<'free' | 'paid'>('free');
  const [paymentRef, setPaymentRef] = useState('');
  const [certId, setCertId] = useState('');
  const [completionNote, setCompletionNote] = useState('');
  const [refundId, setRefundId] = useState('');
  const [refundAmount, setRefundAmount] = useState('');
  const [refundRef, setRefundRef] = useState('');
  const [refundReason, setRefundReason] = useState('');
  const [refundVerified, setRefundVerified] = useState(false);

  const ok = (text: string) => {
    setError('');
    setMessage(text);
  };
  const fail = (e: unknown, fallback: string) => {
    setMessage('');
    setError(apiErrorMessage(e, fallback));
  };

  const profile = useQuery({
    queryKey: ['learning-partner-profile'],
    queryFn: () => api<{ profile: Profile | null }>('/learning/profile'),
  });
  const courses = useQuery({
    queryKey: ['learning-partner-courses'],
    queryFn: () => api<{ courses: Course[] }>('/learning/courses'),
  });
  const offers = useQuery({
    queryKey: ['learning-partner-offers'],
    queryFn: () => api<{ offers: Offer[] }>('/learning/offers'),
  });
  const enrolments = useQuery({
    queryKey: ['learning-partner-enrolments'],
    queryFn: () => api<{ enrolments: Enrolment[] }>('/learning/enrolments'),
  });
  const enquiries = useQuery({
    queryKey: ['learning-partner-enquiries'],
    queryFn: () => api<{ enquiries: Enquiry[] }>('/learning/enquiries'),
  });

  const kycMut = useMutation({
    mutationFn: () =>
      api('/learning/profile', {
        method: 'PUT',
        body: JSON.stringify({
          org_name: orgName,
          registration_evidence: regEvidence,
          authority_evidence: authEvidence,
          issuer_evidence: issuerEvidence,
          claims_issuer: claimsIssuer,
        }),
      }),
    onSuccess: () => {
      ok('Verification submitted. Your profile is in review until a Super Admin decides.');
      setRegEvidence('');
      setAuthEvidence('');
      setIssuerEvidence('');
      void qc.invalidateQueries({ queryKey: ['learning-partner-profile'] });
    },
    onError: (e) => fail(e, 'Could not submit verification.'),
  });

  const courseMut = useMutation({
    mutationFn: () =>
      api('/learning/courses', {
        method: 'POST',
        body: JSON.stringify({
          programme,
          syllabus,
          batch,
          eligibility,
          mode,
          fee_minor: Number(fee),
          discount_minor: Number(discount || 0),
          certificate_available: certAvail,
          certificate_issuer: certIssuer,
          refund_terms: refundTerms,
        }),
      }),
    onSuccess: () => {
      ok('Course version submitted for moderation.');
      setProgramme('');
      setSyllabus('');
      setBatch('');
      setEligibility('');
      setFee('');
      setDiscount('');
      setCertAvail(false);
      setCertIssuer('');
      setRefundTerms('');
      void qc.invalidateQueries({ queryKey: ['learning-partner-courses'] });
    },
    onError: (e) => fail(e, 'Could not submit the course.'),
  });

  const offerMut = useMutation({
    mutationFn: () =>
      api('/learning/offers', {
        method: 'POST',
        body: JSON.stringify({
          course_id: offerCourse,
          eligibility: offerEligibility,
          price_minor: Number(offerPrice),
          discount_minor: Number(offerDiscount || 0),
          final_price_minor: Number(offerPrice) - Number(offerDiscount || 0),
          claim_limit: Number(claimLimit),
          expires_at: expiresAt ? new Date(expiresAt).toISOString() : '',
        }),
      }),
    onSuccess: () => {
      ok('Offer submitted for moderation before public display.');
      setOfferEligibility('');
      setOfferPrice('');
      setOfferDiscount('');
      setClaimLimit('');
      setExpiresAt('');
      void qc.invalidateQueries({ queryKey: ['learning-partner-offers'] });
    },
    onError: (e) => fail(e, 'Could not submit the offer.'),
  });

  const verifyMut = useMutation({
    mutationFn: () =>
      api<{ message: string }>(`/learning/enrolments/${verifyId}/verify`, {
        method: 'POST',
        body: JSON.stringify({ kind: verifyKind, payment_ref: verifyKind === 'paid' ? paymentRef : '' }),
      }),
    onSuccess: (res) => {
      ok(res.message || 'Enrolment verified.');
      setVerifyId('');
      setPaymentRef('');
      void qc.invalidateQueries({ queryKey: ['learning-partner-enrolments'] });
    },
    onError: (e) => fail(e, 'Could not verify the enrolment.'),
  });

  const certMut = useMutation({
    mutationFn: () =>
      api<{ verification_ref: string }>(`/learning/enrolments/${certId}/certificate`, {
        method: 'POST',
        body: JSON.stringify({ completion_note: completionNote }),
      }),
    onSuccess: (res) => {
      ok(`Certificate issued: ${res.verification_ref}`);
      setCertId('');
      setCompletionNote('');
      void qc.invalidateQueries({ queryKey: ['learning-partner-enrolments'] });
    },
    onError: (e) => fail(e, 'Could not issue the certificate.'),
  });

  const refundMut = useMutation({
    mutationFn: () =>
      api<{ success_fee_adjustment_minor: number }>(`/learning/enrolments/${refundId}/refunds`, {
        method: 'POST',
        body: JSON.stringify({
          amount_minor: Number(refundAmount),
          provider_refund_ref: refundRef,
          reason: refundReason,
          verified_refund: refundVerified,
        }),
      }),
    onSuccess: (res) => {
      ok(`Refund recorded. Success fee adjustment: ${inr(res.success_fee_adjustment_minor)}.`);
      setRefundId('');
      setRefundAmount('');
      setRefundRef('');
      setRefundReason('');
      setRefundVerified(false);
      void qc.invalidateQueries({ queryKey: ['learning-partner-enrolments'] });
    },
    onError: (e) => fail(e, 'Could not record the refund.'),
  });

  if (!user) {
    return (
      <Card className="space-y-2 p-3.5 sm:p-4 lg:p-5">
        <h2 className="text-xl font-semibold text-[#0F1B3D]">Sign in as a learning partner</h2>
        <p className="text-sm text-[#475569]">This portal is for authorised learning providers.</p>
      </Card>
    );
  }
  if ((user.role as string) !== 'learning') {
    return (
      <Card className="space-y-2 p-3.5 sm:p-4 lg:p-5">
        <h2 className="text-xl font-semibold text-[#0F1B3D]">Learning partner account required</h2>
        <p className="text-sm text-[#475569]">Signed-in learning providers can manage courses here.</p>
      </Card>
    );
  }

  const p = profile.data?.profile ?? null;
  const courseRows = courses.data?.courses ?? [];
  const offerRows = offers.data?.offers ?? [];
  const enrolmentRows = enrolments.data?.enrolments ?? [];
  const enquiryRows = enquiries.data?.enquiries ?? [];
  const publishedCourses = courseRows.filter((c) => c.status === 'published');

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap gap-2">
        {TABS.map((t) => (
          <button
            key={t}
            type="button"
            onClick={() => setTab(t)}
            className={`min-h-[40px] rounded-xl px-3 text-sm font-semibold sm:min-h-[32px] ${
              tab === t ? 'bg-[#0F1B3D] text-white' : 'bg-slate-50 text-[#0F1B3D]'
            }`}
          >
            {t}
          </button>
        ))}
      </div>

      {message && <p className="rounded-xl bg-[#D3F1E3] px-3 py-2 text-sm text-[#0A5C3D]">{message}</p>}
      {error && <p className="rounded-xl border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700">{error}</p>}

      {tab === 'Verification' && (
        <Card className="space-y-3 p-3.5 sm:p-4 lg:p-5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="text-xl font-semibold text-[#0F1B3D]">Provider verification</h2>
            {p && <StatusBadge status={p.status} />}
          </div>
          <p className="text-sm text-[#475569]">
            Submit registration, authority and claimed certificate issuer evidence. Publication opens after approval.
          </p>
          <div className="grid gap-3 sm:grid-cols-2">
            <label className="space-y-1 text-sm">
              <span className="font-semibold text-[#0F1B3D]">Organisation name</span>
              <TInput value={orgName || p?.org_name || ''} onChange={(e: any) => setOrgName(e.target.value)} />
            </label>
            <label className="space-y-1 text-sm">
              <span className="font-semibold text-[#0F1B3D]">Registration evidence</span>
              <TInput
                placeholder="Registration number or document reference"
                value={regEvidence}
                onChange={(e: any) => setRegEvidence(e.target.value)}
              />
            </label>
            <label className="space-y-1 text-sm">
              <span className="font-semibold text-[#0F1B3D]">Authority evidence</span>
              <TInput
                placeholder="Signatory authority reference"
                value={authEvidence}
                onChange={(e: any) => setAuthEvidence(e.target.value)}
              />
            </label>
            <label className="space-y-1 text-sm">
              <span className="font-semibold text-[#0F1B3D]">Certificate issuer evidence</span>
              <TInput
                placeholder="Required when you claim certificate issuance"
                value={issuerEvidence}
                onChange={(e: any) => setIssuerEvidence(e.target.value)}
              />
            </label>
          </div>
          <label className="flex items-center gap-2 text-sm text-[#0F1B3D]">
            <input
              type="checkbox"
              className="h-5 w-5"
              checked={claimsIssuer}
              onChange={(e) => setClaimsIssuer(e.target.checked)}
            />
            <span>We claim to issue course certificates.</span>
          </label>
          <Btn disabled={kycMut.isPending} onClick={() => kycMut.mutate()}>
            Submit verification
          </Btn>
        </Card>
      )}

      {tab === 'Courses' && (
        <>
          <Card className="space-y-3 p-3.5 sm:p-4 lg:p-5">
            <h2 className="text-xl font-semibold text-[#0F1B3D]">Submit course</h2>
            <div className="grid gap-3 sm:grid-cols-2">
              <label className="space-y-1 text-sm">
                <span className="font-semibold text-[#0F1B3D]">Programme</span>
                <TInput value={programme} onChange={(e: any) => setProgramme(e.target.value)} />
              </label>
              <label className="space-y-1 text-sm">
                <span className="font-semibold text-[#0F1B3D]">Batch</span>
                <TInput value={batch} onChange={(e: any) => setBatch(e.target.value)} />
              </label>
              <label className="space-y-1 text-sm">
                <span className="font-semibold text-[#0F1B3D]">Mode</span>
                <TSelect className={FIELD_CLS} value={mode} onChange={(e) => setMode(e.target.value)}>
                  <option value="online">Online</option>
                  <option value="classroom">Classroom</option>
                  <option value="hybrid">Hybrid</option>
                </TSelect>
              </label>
              <label className="space-y-1 text-sm">
                <span className="font-semibold text-[#0F1B3D]">Eligibility</span>
                <TInput value={eligibility} onChange={(e: any) => setEligibility(e.target.value)} />
              </label>
              <label className="space-y-1 text-sm">
                <span className="font-semibold text-[#0F1B3D]">Fee (₹)</span>
                <input
                  type="number"
                  min={0}
                  className={FIELD_CLS}
                  value={fee}
                  onChange={(e) => setFee(e.target.value)}
                />
              </label>
              <label className="space-y-1 text-sm">
                <span className="font-semibold text-[#0F1B3D]">Discount (₹)</span>
                <input
                  type="number"
                  min={0}
                  className={FIELD_CLS}
                  value={discount}
                  onChange={(e) => setDiscount(e.target.value)}
                />
              </label>
              <label className="space-y-1 text-sm sm:col-span-2">
                <span className="font-semibold text-[#0F1B3D]">Syllabus</span>
                <textarea
                  className="min-h-[80px] w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm text-[#0F1B3D]"
                  value={syllabus}
                  onChange={(e) => setSyllabus(e.target.value)}
                />
              </label>
              <label className="space-y-1 text-sm sm:col-span-2">
                <span className="font-semibold text-[#0F1B3D]">Refund terms</span>
                <TInput value={refundTerms} onChange={(e: any) => setRefundTerms(e.target.value)} />
              </label>
              <label className="space-y-1 text-sm">
                <span className="font-semibold text-[#0F1B3D]">Certificate issuer</span>
                <TInput
                  placeholder="Required when a certificate is offered"
                  value={certIssuer}
                  onChange={(e: any) => setCertIssuer(e.target.value)}
                />
              </label>
              <label className="flex items-center gap-2 self-end text-sm text-[#0F1B3D]">
                <input
                  type="checkbox"
                  className="h-5 w-5"
                  checked={certAvail}
                  onChange={(e) => setCertAvail(e.target.checked)}
                />
                <span>Certificate available on completion</span>
              </label>
            </div>
            <Btn disabled={courseMut.isPending} onClick={() => courseMut.mutate()}>
              Submit for moderation
            </Btn>
          </Card>

          <Card className="space-y-3 p-3.5 sm:p-4 lg:p-5">
            <h2 className="text-xl font-semibold text-[#0F1B3D]">Your course versions</h2>
            {courseRows.length === 0 ? (
              <EmptyState title="No courses yet" description="Submitted course versions appear here." />
            ) : (
              <div className="space-y-2">
                {courseRows.map((c) => (
                  <div
                    key={c.id}
                    className="flex flex-wrap items-center justify-between gap-2 rounded-xl bg-slate-50 p-3"
                  >
                    <div className="min-w-0">
                      <p className="text-sm font-semibold text-[#0F1B3D]">
                        {c.programme} · {c.batch}
                      </p>
                      <p className="text-xs text-[#475569]">
                        {c.mode} · {inr(c.final_fee_minor)} · v{c.version}
                      </p>
                    </div>
                    <StatusBadge status={c.status} />
                  </div>
                ))}
              </div>
            )}
          </Card>
        </>
      )}

      {tab === 'Offers' && (
        <>
          <Card className="space-y-3 p-3.5 sm:p-4 lg:p-5">
            <h2 className="text-xl font-semibold text-[#0F1B3D]">Submit offer</h2>
            <div className="grid gap-3 sm:grid-cols-2">
              <label className="space-y-1 text-sm sm:col-span-2">
                <span className="font-semibold text-[#0F1B3D]">Course</span>
                <TSelect className={FIELD_CLS} value={offerCourse} onChange={(e) => setOfferCourse(e.target.value)}>
                  <option value="">Select a published course</option>
                  {publishedCourses.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.programme} · {c.batch} (v{c.version})
                    </option>
                  ))}
                </TSelect>
              </label>
              <label className="space-y-1 text-sm sm:col-span-2">
                <span className="font-semibold text-[#0F1B3D]">Student eligibility</span>
                <TInput value={offerEligibility} onChange={(e: any) => setOfferEligibility(e.target.value)} />
              </label>
              <label className="space-y-1 text-sm">
                <span className="font-semibold text-[#0F1B3D]">Price (₹)</span>
                <input
                  type="number"
                  min={0}
                  className={FIELD_CLS}
                  value={offerPrice}
                  onChange={(e) => setOfferPrice(e.target.value)}
                />
              </label>
              <label className="space-y-1 text-sm">
                <span className="font-semibold text-[#0F1B3D]">Disclosed discount (₹)</span>
                <input
                  type="number"
                  min={0}
                  className={FIELD_CLS}
                  value={offerDiscount}
                  onChange={(e) => setOfferDiscount(e.target.value)}
                />
              </label>
              <label className="space-y-1 text-sm">
                <span className="font-semibold text-[#0F1B3D]">Claim limit</span>
                <input
                  type="number"
                  min={1}
                  className={FIELD_CLS}
                  value={claimLimit}
                  onChange={(e) => setClaimLimit(e.target.value)}
                />
              </label>
              <label className="space-y-1 text-sm">
                <span className="font-semibold text-[#0F1B3D]">Expires at</span>
                <input
                  type="datetime-local"
                  className={FIELD_CLS}
                  value={expiresAt}
                  onChange={(e) => setExpiresAt(e.target.value)}
                />
              </label>
            </div>
            <Btn disabled={offerMut.isPending} onClick={() => offerMut.mutate()}>
              Submit offer
            </Btn>
          </Card>

          <Card className="space-y-3 p-3.5 sm:p-4 lg:p-5">
            <h2 className="text-xl font-semibold text-[#0F1B3D]">Your offers</h2>
            {offerRows.length === 0 ? (
              <EmptyState title="No offers yet" description="Offers enter moderation before public display." />
            ) : (
              <div className="space-y-2">
                {offerRows.map((o) => (
                  <div
                    key={o.id}
                    className="flex flex-wrap items-center justify-between gap-2 rounded-xl bg-slate-50 p-3"
                  >
                    <div className="min-w-0">
                      <p className="text-sm font-semibold text-[#0F1B3D]">{o.programme}</p>
                      <p className="text-xs text-[#475569]">
                        {inr(o.price_minor)} less {inr(o.discount_minor)} = {inr(o.final_price_minor)} ·{' '}
                        {o.claimed_count}/{o.claim_limit} claimed
                      </p>
                    </div>
                    <StatusBadge status={o.status} />
                  </div>
                ))}
              </div>
            )}
          </Card>
        </>
      )}

      {tab === 'Enrolments' && (
        <Card className="space-y-3 p-3.5 sm:p-4 lg:p-5">
          <h2 className="text-xl font-semibold text-[#0F1B3D]">Enrolments</h2>
          {enrolmentRows.length === 0 ? (
            <EmptyState title="No enrolments yet" description="Student enrolments appear here for verification." />
          ) : (
            <div className="space-y-3">
              {enrolmentRows.map((en) => (
                <div key={en.id} className="space-y-2 rounded-xl bg-slate-50 p-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="min-w-0">
                      <p className="text-sm font-semibold text-[#0F1B3D]">{en.programme}</p>
                      <p className="break-all text-xs text-[#475569]">
                        {en.student_email} · {en.kind} · {en.created_at} IST
                      </p>
                    </div>
                    <div className="flex flex-wrap items-center gap-2">
                      <StatusBadge status={en.status} />
                      {en.invoice_event && <StatusBadge status="paid" label="Invoice event" />}
                    </div>
                  </div>
                  {en.access_info && <p className="text-sm text-[#475569]">{en.access_info}</p>}
                  {en.certificate_ref && (
                    <p className="text-sm text-[#0F1B3D]">
                      Certificate: <span className="font-mono text-xs">{en.certificate_ref}</span>
                    </p>
                  )}
                  {en.status === 'pending' && (
                    <div className="flex flex-wrap items-end gap-2">
                      <label className="space-y-1 text-sm">
                        <span className="font-semibold text-[#0F1B3D]">Kind</span>
                        <TSelect
                          className={FIELD_CLS}
                          value={verifyId === en.id ? verifyKind : 'free'}
                          onChange={(e) => {
                            setVerifyId(en.id);
                            setVerifyKind(e.target.value as 'free' | 'paid');
                          }}
                        >
                          <option value="free">Free enrolment</option>
                          <option value="paid">Paid enrolment</option>
                        </TSelect>
                      </label>
                      {(verifyId === en.id ? verifyKind : 'free') === 'paid' && (
                        <label className="space-y-1 text-sm">
                          <span className="font-semibold text-[#0F1B3D]">Payment reference</span>
                          <TInput
                            placeholder="Gateway payment reference"
                            value={verifyId === en.id ? paymentRef : ''}
                            onChange={(e: any) => {
                              setVerifyId(en.id);
                              setPaymentRef(e.target.value);
                            }}
                          />
                        </label>
                      )}
                      <Btn
                        size="sm"
                        disabled={verifyMut.isPending}
                        onClick={() => {
                          if (verifyId !== en.id) setVerifyId(en.id);
                          verifyMut.mutate();
                        }}
                      >
                        Verify enrolment
                      </Btn>
                    </div>
                  )}
                  {en.status === 'active' && !en.certificate_ref && (
                    <div className="flex flex-wrap items-end gap-2">
                      <label className="space-y-1 text-sm">
                        <span className="font-semibold text-[#0F1B3D]">Completion note</span>
                        <TInput
                          placeholder="Qualifying completion evidence"
                          value={certId === en.id ? completionNote : ''}
                          onChange={(e: any) => {
                            setCertId(en.id);
                            setCompletionNote(e.target.value);
                          }}
                        />
                      </label>
                      <Btn size="sm" disabled={certMut.isPending} onClick={() => certMut.mutate()}>
                        Issue certificate
                      </Btn>
                    </div>
                  )}
                  {en.status === 'active' && (
                    <details className="rounded-xl bg-white p-3">
                      <summary className="min-h-[40px] cursor-pointer text-sm font-semibold text-[#0F1B3D] sm:min-h-[32px]">
                        Record refund
                      </summary>
                      <div className="mt-2 grid gap-2 sm:grid-cols-2">
                        <label className="space-y-1 text-sm">
                          <span className="font-semibold text-[#0F1B3D]">Refund amount (₹)</span>
                          <input
                            type="number"
                            min={0}
                            className={FIELD_CLS}
                            value={refundId === en.id ? refundAmount : ''}
                            onChange={(e) => {
                              setRefundId(en.id);
                              setRefundAmount(e.target.value);
                            }}
                          />
                        </label>
                        <label className="space-y-1 text-sm">
                          <span className="font-semibold text-[#0F1B3D]">Provider refund reference</span>
                          <TInput
                            value={refundId === en.id ? refundRef : ''}
                            onChange={(e: any) => {
                              setRefundId(en.id);
                              setRefundRef(e.target.value);
                            }}
                          />
                        </label>
                        <label className="space-y-1 text-sm sm:col-span-2">
                          <span className="font-semibold text-[#0F1B3D]">Reason</span>
                          <TInput
                            value={refundId === en.id ? refundReason : ''}
                            onChange={(e: any) => {
                              setRefundId(en.id);
                              setRefundReason(e.target.value);
                            }}
                          />
                        </label>
                        <label className="flex items-center gap-2 text-sm text-[#0F1B3D] sm:col-span-2">
                          <input
                            type="checkbox"
                            className="h-5 w-5"
                            checked={refundId === en.id && refundVerified}
                            onChange={(e) => {
                              setRefundId(en.id);
                              setRefundVerified(e.target.checked);
                            }}
                          />
                          <span>I confirm the provider refund was reconciled.</span>
                        </label>
                        <div className="sm:col-span-2">
                          <Btn size="sm" disabled={refundMut.isPending} onClick={() => refundMut.mutate()}>
                            Record refund
                          </Btn>
                        </div>
                      </div>
                    </details>
                  )}
                </div>
              ))}
            </div>
          )}
        </Card>
      )}

      {tab === 'Enquiries' && (
        <Card className="space-y-3 p-3.5 sm:p-4 lg:p-5">
          <h2 className="text-xl font-semibold text-[#0F1B3D]">Student enquiries</h2>
          {enquiryRows.length === 0 ? (
            <EmptyState title="No enquiries yet" description="Student enquiries about your courses appear here." />
          ) : (
            <div className="space-y-2">
              {enquiryRows.map((en) => (
                <div key={en.id} className="space-y-1 rounded-xl bg-slate-50 p-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <p className="text-sm font-semibold text-[#0F1B3D]">
                      {en.programme} · <span className="font-mono text-xs">{en.reference}</span>
                    </p>
                    <StatusBadge status={en.status} />
                  </div>
                  <p className="break-all text-xs text-[#475569]">
                    {en.student_email} · {en.created_at} IST
                  </p>
                  <p className="text-sm text-[#475569]">{en.message}</p>
                </div>
              ))}
            </div>
          )}
        </Card>
      )}
    </div>
  );
}
