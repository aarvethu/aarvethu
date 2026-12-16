// features/student/application-card.tsx — redesigned "Track your progress" card
// (student applications tracker, doc §6.1i). A DITTO of the reference tracker
// image, replacing the retired components/application-card.tsx (its only prior
// consumer). Every visible value is REAL — status, college/city/pin, course,
// app number, deadline, timeline dates, offer date — no invented
// figures (AGENTS.md §3.4). All prior behavior is preserved verbatim: withdraw,
// receipts + admission letter (jspdf), cancel-admission window,
// per-app college chat, PaymentModal, and the offer-review modal.
'use client';
import { useEffect, useRef, useState } from 'react';
import Image from 'next/image';
import { useQuery } from '@tanstack/react-query';
import { api } from '@/lib/api-client';
import { T, C } from '@/lib/tokens';
import { Btn, Modal, ChatInput } from '@/components/ui';
import { I } from '@/components/ui/icons';
import { StudentBadge, studentStatusVariant } from '@/components/ui/student-feedback';
import { StudentCard } from '@/components/ui/student-card';
import { useAuth } from '@/lib/auth-context';
import { useToast } from '@/lib/toast-context';
import {
  usePayments,
  useRefunds,
  useWithdraw,
  useCancelAdmission,
  useAcceptOffer,
  useTimeline,
  type ApplicationListItem,
  type Payment,
  type TimelineEntry,
} from '@/features/admissions/hooks';
import { useChats, useChatMessages, useOpenChat, useSendChat } from '@/features/engagement/hooks';
import { useKYCDocuments, KycUploadDialog } from '@/features/student/kyc-upload';
import { useCollegeDetail } from '@/hooks/use-college-detail';
import { PaymentModal, PayMeta } from '@/components/payment-modal';
import {
  STATUS_LABEL,
  CARD_STATUS_PILL,
  stageState,
  fmtMoney,
  fmtDateShort,
  daysUntil,
  MAX_COLLEGE_APPLICATION_FEE,
} from '@/lib/admissions-constants';
import { categoryDisplayName } from '@/lib/category-icons';
import { collegeImage } from '@/lib/campus-photo';
import { viewPDF, downloadPDF } from '@/lib/pdf';
import { useLegalDoc } from '@/hooks/use-legal-doc';

interface PayOpen {
  type: 'application_fee' | 'admission_fee';
  amount: number;
  applicationId: string;
}

export const StudentApplicationCard: React.FC<{
  app: ApplicationListItem;
  focused?: boolean;
  autoOpenFee?: boolean;
  hasConfirmedElsewhere?: boolean;
}> = ({ app, focused, autoOpenFee = false, hasConfirmedElsewhere = false }) => {
  const { user } = useAuth();
  const { notify } = useToast();
  const [payOpen, setPayOpen] = useState<PayOpen | null>(null);
  const [offerModalOpen, setOfferModalOpen] = useState(false);
  const [chatOpen, setChatOpen] = useState(false);
  const [detailsOpen, setDetailsOpen] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);
  const [confirmAction, setConfirmAction] = useState<'withdraw' | 'cancel' | null>(null);
  // KYC gate (user-directed 2026-10-29): prompted when the student has no
  // current KYC document at offer acceptance. Soft — they may continue without.
  const [kycGateOpen, setKycGateOpen] = useState(false);
  const [kycDialogOpen, setKycDialogOpen] = useState(false);
  const autoPayOpened = useRef(false);

  const { data: college } = useCollegeDetail(app.college_id);
  // Only offer-stage cards need the KYC status.
  const { data: kycStatus } = useKYCDocuments(app.status === 'offer' || app.status === 'fee_pending');
  const hasCurrentKyc = !!kycStatus?.has_current;
  const terminal = ['withdrawn', 'rejected', 'offer_unavailable'].includes(app.status);
  const timelineNeeded =
    detailsOpen ||
    ['correction_required', 'offer', 'fee_pending', 'confirmed', 'withdrawn', 'rejected', 'offer_unavailable'].includes(
      app.status,
    );
  const paymentsNeeded = detailsOpen || ['offer', 'fee_pending', 'confirmed'].includes(app.status);
  const { data: payData } = usePayments(app.id, paymentsNeeded);
  const { data: refundsData } = useRefunds();
  const { data: chatsData } = useChats();
  const { data: timelineData } = useTimeline(app.id, timelineNeeded);
  const withdraw = useWithdraw();
  const cancelAdmission = useCancelAdmission();
  const acceptOffer = useAcceptOffer();
  const sendChat = useSendChat();
  const openChat = useOpenChat();

  const { data: refundDoc } = useLegalDoc('refund_policy');
  const { data: termsDoc } = useLegalDoc('terms');

  const course = college?.courses.find((x) => x.id === app.course_id);
  const payments = payData?.payments || [];
  const timeline: TimelineEntry[] = timelineData?.timeline || [];
  const refunds = (refundsData?.refund_requests || []).filter(
    (r) => r.application_id === app.id,
  );

  const chat = (chatsData?.chats || []).find((ch) => ch.college_id === app.college_id);
  const { data: messagesData } = useChatMessages(chatOpen ? chat?.id : undefined);
  const messages = messagesData?.messages || [];

  // Cancel-admission window eligibility (reference slaCancelWindow L420–432).
  const { data: cancelEligibility, refetch: refetchCancelEligibility } = useQuery({
    queryKey: ['cancel-eligibility', app.id],
    queryFn: () =>
      api<{ eligible: boolean; reason?: string; cancellation_days?: number }>(
        `/applications/${app.id}/cancel-admission`,
      ),
    enabled: app.status === 'confirmed',
  });

  // ─── Derived display values (all REAL) ─────────────────────────────────────

  const pill = CARD_STATUS_PILL[app.status] || { label: STATUS_LABEL[app.status] || app.status, color: C.muted };
  const typeLabel = college?.institution_type
    ? categoryDisplayName(college.institution_type)
    : '';
  const location =
    college?.city && college?.state
      ? `${college.city}, ${college.state}${college.pin ? ` — ${college.pin}` : ''}`
      : '';

  // Deadline: prefer the real per-course app_deadline, fall back to the college
  // admission deadline (doc §6.1i).
  const deadline = course?.app_deadline || college?.admission?.deadline;
  const dLeft = daysUntil(deadline);
  const deadlinePassed = dLeft !== null && dLeft < 0;

  // Timeline date per real status (for stepper + offer date).
  const timelineDates: Record<string, string> = {};
  timelineDates.submitted = app.created_at;
  if (app.latest_timeline) {
    timelineDates[app.latest_timeline.status] = app.latest_timeline.created_at;
  }
  for (const t of timeline) {
    if (!(t.status in timelineDates)) timelineDates[t.status] = t.created_at;
  }
  const offerEntry = timeline.find((t) => t.status === 'offer');
  const { stages, correction } = stageState(app.status, timelineDates);

  // Real admission-confirmation date (never today's date): prefer the paid
  // admission-fee payment, then the recorded offer acceptance, then the real
  // 'confirmed' timeline entry.
  const admissionPaid = payments.find((p) => p.type === 'admission_fee' && p.status === 'paid');
  const confirmedOn = admissionPaid?.created_at || app.offer_accepted_at || timelineDates.confirmed || '';

  // Listed admission fee (user-directed 2026-09-28): the college's published
  // fee is charged 100% to the college — the old round(tuition × 0.1) formula is
  // retired. A missing fee blocks the pay CTA below.
  const admissionFee = Math.max(0, Math.round(Number(college?.admission?.admission_fee) || 0));
  const admissionFeeSet = admissionFee > 0;
  // Application fee model (AY 2027–28 deduction model): the student pays the
  // college's listed fee (₹0–750) only. AARVETHU's ₹250 application service
  // charge is deducted from that fee, never added. Mirrors apply-wizard + the server.
  const collegeAppFee = Math.max(0, Math.min(MAX_COLLEGE_APPLICATION_FEE, Math.round(Number(college?.admission?.application_fee) || 0)));
  const applicationFee = college && course ? collegeAppFee : 0;
  const payMeta: PayMeta | undefined =
    college && course
      ? {
          collegeName: college.name,
          courseName: course.name,
          appNumber: app.app_number,
          cancellationDays: college.admission?.admission_cancellation_days,
          deadline: college.admission?.deadline,
        }
      : undefined;

  useEffect(() => {
    if (!autoOpenFee || autoPayOpened.current || !applicationFee) return;
    autoPayOpened.current = true;
    setPayOpen({ type: 'application_fee', amount: applicationFee, applicationId: app.id });
  }, [app.id, applicationFee, autoOpenFee]);

  // ─── Handlers (preserved verbatim from the retired card) ───────────────────

  function receiptLines(p: Payment): string[] {
    return [
      'Demo / Sandbox — not a real financial document',
      '',
      `Transaction ID: ${p.txn_id}`,
      `Date: ${p.created_at.slice(0, 10)}`,
      `Student: ${user?.name || ''}`,
      `College: ${app.college_name}`,
      `Course: ${app.course_name}`,
      `Payment type: ${p.type}`,
      `Method: ${p.method || '—'}`,
      `Amount paid: ${fmtMoney(p.amount)}`,
      ...(p.type === 'application_fee' && app.application_fee_amount
        ? [
            `  College receives: ${fmtMoney(app.application_fee_college || 0)}`,
            `  AARVETHU service charge (deducted from the college fee): ${fmtMoney(app.application_fee_platform || 0)}`,
          ]
        : []),
      `Status: ${p.status.toUpperCase()}`,
      '',
      'Payment Sandbox — No Real Money.',
    ];
  }

  function admissionLetterLines(): string[] {
    return [
      'Demo / Sandbox — not an official admission document',
      '',
      `Student: ${user?.name || ''} (${user?.student_id || '—'})`,
      `College: ${app.college_name} (${college?.college_code || '—'})`,
      `Course: ${app.course_name}`,
      `Application: ${app.app_number}`,
      `Admission Number: ${app.admission_number || '—'}`,
      `Admission confirmed: ${confirmedOn ? fmtDateShort(confirmedOn) : '—'}`,
      '',
      'This letter confirms your seat is reserved pending any final college formalities.',
      '',
      'AARVETHU Sandbox Admission Letter.',
    ];
  }

  function performWithdraw() {
    withdraw.mutate(app.id, {
      onSuccess: () => setConfirmAction(null),
      onError: (err) => notify(err.message),
    });
  }

  function performCancelAdmission() {
    cancelAdmission.mutate(app.id, {
      onSuccess: () => {
        setConfirmAction(null);
        notify('Cancellation & refund request submitted.');
      },
      onError: (err) => notify(err.message),
    });
  }

  function doAcceptOffer() {
    acceptOffer.mutate(app.id, {
      onSuccess: () => {
        setOfferModalOpen(false);
        setPayOpen({ type: 'admission_fee', amount: admissionFee, applicationId: app.id });
      },
      onError: (err) => notify(err.message),
    });
  }

  function handleAcceptOffer() {
    // Soft KYC gate: prompt when no current document exists, but never block.
    if (!hasCurrentKyc) {
      setOfferModalOpen(false);
      setKycGateOpen(true);
      return;
    }
    doAcceptOffer();
  }

  function handleSendChat(text: string) {
    if (chat) {
      sendChat.mutate({ chatId: chat.id, text }, { onError: (err) => notify(err.message) });
      return;
    }
    openChat.mutate(
      { collegeId: app.college_id, text },
      { onError: (err) => notify(err.message) },
    );
  }

  // Kebab actions — every item from the retired card, preserved verbatim.
  const menuItems: { label: string; onClick: () => void; danger?: boolean }[] = [];
  if (!['confirmed', 'rejected', 'withdrawn', 'offer_unavailable'].includes(app.status)) {
    menuItems.push({ label: 'Withdraw & request refund', onClick: () => setConfirmAction('withdraw'), danger: true });
  }
  if (app.status === 'confirmed' && cancelEligibility?.eligible) {
    menuItems.push({ label: 'Request admission cancellation', onClick: () => setConfirmAction('cancel') });
  }
  payments.forEach((p) => {
    menuItems.push({
      label: `View receipt (${p.type === 'application_fee' ? 'app fee' : 'admission fee'})`,
      onClick: () => viewPDF('AARVETHU — Payment Receipt', receiptLines(p)),
    });
    menuItems.push({
      label: `Download receipt (${p.txn_id})`,
      onClick: () =>
        downloadPDF(`AARVETHU_Receipt_${p.txn_id}.pdf`, 'AARVETHU — Payment Receipt', receiptLines(p)),
    });
  });
  if (app.status === 'confirmed') {
    menuItems.push({
      label: 'View admission letter',
      onClick: () => viewPDF('AARVETHU — Admission Letter', admissionLetterLines()),
    });
    menuItems.push({
      label: 'Download admission letter',
      onClick: () =>
        downloadPDF(
          'AARVETHU_Admission_Letter.pdf',
          'AARVETHU — Admission Letter',
          admissionLetterLines(),
        ),
    });
  }

  // Status CTA (right of footer) — preserved verbatim from the retired card.
  const showOfferCta = app.status === 'offer';
  const showWithdrawBtn = !['confirmed', 'rejected', 'withdrawn', 'offer_unavailable'].includes(
    app.status,
  );
  const showContactCollege = !terminal;
  const showDeadline = ['submitted', 'under_review', 'correction_required', 'shortlisted'].includes(
    app.status,
  );
  const latestCorrection =
    [...timeline].reverse().find((entry) => entry.status === 'correction_required') ||
    (app.latest_timeline?.status === 'correction_required' ? app.latest_timeline : undefined);
  const terminalEntry =
    [...timeline].reverse().find((entry) => entry.status === app.status) ||
    (app.latest_timeline?.status === app.status ? app.latest_timeline : undefined);

  return (
    <StudentCard
      className={`p-4 sm:p-5 ${focused ? 'ring-2' : ''}`}
      style={focused ? { borderColor: T.trust, boxShadow: `0 0 0 3px ${T.trust}22` } : {}}
    >
      {/* ─── Top row: photo | identity | right rail + kebab ─────────────────── */}
      <div className="flex flex-wrap gap-3 sm:gap-4">
        <Image
          src={collegeImage(app.college_id)}
          alt={app.college_name}
          width={112}
          height={84}
          sizes="112px"
          className="w-28 h-[84px] rounded-xl object-cover shrink-0 hidden sm:block"
        />
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-1.5">
            <StudentBadge variant={studentStatusVariant(app.status)}>{pill.label}</StudentBadge>
            {typeLabel && <StudentBadge variant="info">{typeLabel}</StudentBadge>}
          </div>
          <p className="mt-1.5 truncate text-base font-bold text-lumina-foreground">
            {app.college_name}
          </p>
          {location && (
            <p className="mt-0.5 flex items-center gap-1 truncate text-xs text-lumina-muted-foreground">
              <I.MapPin size={12} />
              {location}
            </p>
          )}
          <p className="mt-0.5 truncate text-xs text-lumina-muted-foreground">
            {app.course_name}
          </p>
          <p className="mt-0.5 text-[11px] font-medium text-lumina-muted-foreground">
            Application ID: {app.app_number}
            {app.admission_number && ` · Admission No: ${app.admission_number}`}
          </p>
        </div>

        {/* Right rail: deadline mini-card / offer date, then kebab */}
        <div className="flex flex-col items-end gap-2 shrink-0">
          {app.status === 'offer' || app.status === 'fee_pending' ? (
            offerEntry ? (
              <div className="rounded-2xl bg-green-50 px-3 py-2 text-right dark:bg-green-950/40">
                <p className="text-[10px] font-bold uppercase tracking-wide text-green-700 dark:text-green-300">
                  Offer issued on
                </p>
                <p className="text-sm font-extrabold text-lumina-foreground">
                  {fmtDateShort(offerEntry.created_at)}
                </p>
              </div>
            ) : null
          ) : app.status === 'confirmed' ? (
            <StudentBadge variant="success" className="max-w-[220px] text-center">
              Admission confirmed{app.admission_number ? ` · ${app.admission_number}` : ''}
            </StudentBadge>
          ) : showDeadline ? (
            <div
              className="min-w-0 rounded-2xl bg-lumina-secondary px-3 py-2 text-right sm:min-w-[132px]"
            >
              <p className="flex items-center justify-end gap-1 text-[10px] font-bold uppercase tracking-wide text-lumina-primary">
                <I.Calendar size={11} /> Application deadline
              </p>
              <p className="text-sm font-extrabold text-lumina-foreground">
                {deadline ? fmtDateShort(deadline) : '—'}
              </p>
              <p className={`text-[11px] font-medium ${deadlinePassed ? 'text-red-700' : 'text-green-700'}`}>
                {dLeft === null
                  ? 'Deadline not set'
                  : deadlinePassed
                    ? 'Deadline passed · review may continue'
                    : `${dLeft} days left`}
              </p>
            </div>
          ) : null}

          {menuItems.length > 0 && (
            <div className="relative">
              <button
                onClick={() => setMenuOpen((v) => !v)}
                className="rounded-lg p-2 text-lumina-muted-foreground hover:opacity-80 sm:p-1.5"
                aria-label="More actions"
              >
                <I.MoreHorizontal size={18} />
              </button>
              {menuOpen && (
                <>
                  <div className="fixed inset-0 z-10" onClick={() => setMenuOpen(false)} />
                  <div className="absolute right-0 z-20 mt-1 w-56 rounded-xl border border-lumina-border bg-lumina-card py-1 shadow-2xl">
                    {menuItems.map((m, i) => (
                      <button
                        key={i}
                        onClick={() => {
                          setMenuOpen(false);
                          m.onClick();
                        }}
                        className={`w-full px-3 py-2 text-left text-xs hover:opacity-80 ${m.danger ? 'text-red-700' : 'text-lumina-foreground'}`}
                      >
                        {m.label}
                      </button>
                    ))}
                  </div>
                </>
              )}
            </div>
          )}
        </div>
      </div>

      {/* ─── Congratulations chip (only when a real offer exists) ──────────── */}
      {app.status === 'offer' && (
        <div className="mt-3 flex items-center gap-2 rounded-2xl bg-green-50 px-3 py-2 text-green-800 dark:bg-green-950/40 dark:text-green-200">
          <I.PartyPopper size={16} color={T.growth} />
          <p className="text-sm font-semibold">
            Congratulations! You&apos;ve received an offer.
          </p>
        </div>
      )}

      {app.status === 'correction_required' && (
        <div className="mt-3 rounded-2xl border border-amber-200 bg-amber-50 px-4 py-3 text-amber-900 dark:border-amber-900 dark:bg-amber-950/40 dark:text-amber-100">
          <p className="text-sm font-semibold">The college has requested changes.</p>
          {latestCorrection?.note && <p className="mt-1 text-xs">{latestCorrection.note}</p>}
          <p className="mt-1 text-xs">
            Use Contact College to respond — the college will re-review your application.
          </p>
        </div>
      )}

      {/* ─── 5-stage stepper (dates from real timeline) ────────────────────── */}
      <div className="mt-5">
        <div className="flex items-center gap-1 sm:gap-2">
          {stages.map((s, i) => {
            const isLast = i === stages.length - 1;
            return (
              <div key={s.key} className={`flex items-center ${isLast ? '' : 'flex-1'}`}>
                <div className="flex flex-col items-center">
                  <div className={`flex h-7 w-7 items-center justify-center rounded-full border-2 ${
                    s.done
                      ? 'border-green-500 bg-green-500 text-white'
                      : s.current
                        ? correction
                          ? 'border-amber-500 bg-lumina-card text-amber-600'
                          : 'border-lumina-primary bg-lumina-card text-lumina-primary'
                        : 'border-lumina-border bg-lumina-secondary text-lumina-muted-foreground'
                  }`}>
                    {s.done ? (
                      <I.Check size={14} />
                    ) : s.current ? (
                      <span className="h-2 w-2 rounded-full bg-current" />
                    ) : (
                      <span className="h-2 w-2 rounded-full bg-current" />
                    )}
                  </div>
                  <p className={`mt-1.5 text-center text-[10px] font-semibold leading-tight ${s.done || s.current ? 'text-lumina-foreground' : 'text-lumina-muted-foreground'}`}>
                    {s.label}
                  </p>
                  {s.date && (
                    <p className="mt-0.5 text-[9px] text-lumina-muted-foreground">
                      {fmtDateShort(s.date)}
                    </p>
                  )}
                </div>
                {!isLast && (
                  <div className={`mx-1 mb-4 h-0.5 flex-1 ${stages[i + 1]?.done || s.done ? 'bg-green-500' : 'bg-lumina-border'}`} />
                )}
              </div>
            );
          })}
        </div>
      </div>

      {terminal && (
        <div className="mt-3 flex flex-wrap items-center gap-2 text-xs text-lumina-muted-foreground">
          <StudentBadge variant={studentStatusVariant(app.status)}>
            {STATUS_LABEL[app.status] || app.status}
          </StudentBadge>
          {terminalEntry?.note && <span>{terminalEntry.note}</span>}
        </div>
      )}

      {/* ─── Footer row: chip buttons + status CTA + View Details + kebab ───── */}
      <div className="mt-5 flex flex-wrap items-center gap-2 border-t border-lumina-border pt-4">
        {showContactCollege && (
          <button
            onClick={() => setChatOpen((v) => !v)}
            className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl bg-lumina-secondary px-3 py-2 text-xs font-semibold text-lumina-foreground hover:opacity-80"
          >
            <I.Mail size={13} />
            Contact College
            <I.ChevronRight size={13} />
          </button>
        )}

        <div className="flex items-center gap-2 ml-auto flex-wrap">
          {showOfferCta && (
            <Btn
              tone="trust"
              className="!text-xs !py-2 !min-h-[40px]"
              disabled={hasConfirmedElsewhere || !admissionFeeSet}
              onClick={() =>
                app.offer_accepted_at
                  ? setPayOpen({ type: 'admission_fee', amount: admissionFee, applicationId: app.id })
                  : (setOfferModalOpen(true), refetchCancelEligibility())
              }
            >
              {hasConfirmedElsewhere
                ? 'Admission already secured elsewhere'
                : !admissionFeeSet
                  ? 'Admission fee not published'
                  : app.offer_accepted_at
                    ? 'Pay admission fee'
                    : 'Review & Accept Offer'}
            </Btn>
          )}
          {showOfferCta && !admissionFeeSet && !hasConfirmedElsewhere && (
            <p className="text-[11px] text-red-600">
              This college hasn&apos;t published an admission fee yet — contact the college.
            </p>
          )}
          <Btn
            variant="outline"
            tone="trust"
            className="!text-xs !py-2 !min-h-[40px]"
            onClick={() => setDetailsOpen((v) => !v)}
          >
            View Details
          </Btn>
          {showWithdrawBtn && (
            <Btn
              variant="outline"
              tone="danger"
              className="!text-xs !py-2 !min-h-[40px] hidden sm:inline-flex"
              disabled={withdraw.isPending}
              onClick={() => setConfirmAction('withdraw')}
            >
              Withdraw & request refund
            </Btn>
          )}
          {app.status === 'confirmed' && cancelEligibility?.eligible && (
            <Btn
              variant="outline"
              tone="trust"
              className="!text-xs !py-2 !min-h-[40px] hidden sm:inline-flex"
              disabled={cancelAdmission.isPending}
              onClick={() => setConfirmAction('cancel')}
            >
              Request admission cancellation
            </Btn>
          )}
        </div>
      </div>

      {/* ─── View Details panel: full real timeline + payments + refunds ───── */}
      {detailsOpen && (
        <div className="mt-4 border-t border-lumina-border pt-4">
          <p className="mb-2 text-xs font-bold uppercase tracking-wide text-lumina-muted-foreground">
            Application timeline
          </p>
          <div className="space-y-2">
            {timeline.length === 0 && (
              <p className="text-xs text-lumina-muted-foreground">
                No timeline events yet.
              </p>
            )}
            {timeline.map((t) => (
              <div key={t.id} className="flex items-start gap-2 text-xs">
                <StudentBadge variant={studentStatusVariant(t.status)}>
                  {STATUS_LABEL[t.status] || t.status}
                </StudentBadge>
                <div className="min-w-0">
                  {t.note && <p className="truncate text-lumina-foreground">{t.note}</p>}
                  <p className="text-[10px] text-lumina-muted-foreground">
                    {fmtDateShort(t.created_at)}
                  </p>
                </div>
              </div>
            ))}
          </div>

          {payments.length > 0 && (
            <>
              <p className="mb-2 mt-4 text-xs font-bold uppercase tracking-wide text-lumina-muted-foreground">
                Payments
              </p>
              <div className="space-y-1.5">
                {payments.map((p) => (
                  <div key={p.id} className="flex flex-wrap items-center justify-between gap-2 text-xs">
                    <span className="text-lumina-foreground">
                      {p.type === 'application_fee' ? 'Application fee' : 'Admission fee'} · {fmtMoney(p.amount)}
                    </span>
                    <span className="flex items-center gap-2">
                      <span className="font-mono text-lumina-muted-foreground">{p.txn_id}</span>
                      <StudentBadge variant={studentStatusVariant(p.status)}>{p.status}</StudentBadge>
                      <button className="font-semibold text-lumina-primary" onClick={() => viewPDF('AARVETHU — Payment Receipt', receiptLines(p))}>View</button>
                      <button className="font-semibold text-lumina-primary" onClick={() => downloadPDF(`AARVETHU_Receipt_${p.txn_id}.pdf`, 'AARVETHU — Payment Receipt', receiptLines(p))}>Download</button>
                    </span>
                  </div>
                ))}
              </div>
            </>
          )}

          {refunds.length > 0 && (
            <>
              <p className="mb-2 mt-4 text-xs font-bold uppercase tracking-wide text-lumina-muted-foreground">
                Refunds
              </p>
              <div className="flex flex-wrap gap-1.5">
                {refunds.map((r) => (
                  <StudentBadge
                    key={r.id}
                    variant={studentStatusVariant(r.status)}
                  >
                    {r.type === 'admission_fee' ? 'Admission cancellation' : 'Refund'}{' '}
                    {r.refund_percent ? `(${r.refund_percent}%)` : ''} — {r.status}
                  </StudentBadge>
                ))}
              </div>
            </>
          )}
        </div>
      )}

      {/* ─── Chat panel (preserved verbatim) ───────────────────────────────── */}
      {chatOpen && (
        <div className="mt-4 border-t border-lumina-border pt-4">
          <div className="max-h-40 overflow-y-auto space-y-2 mb-2">
            {messages.map((m) => (
              <div
                key={m.id}
                className={`max-w-[80%] rounded-xl px-3 py-1.5 text-xs ${m.sender === 'student' ? 'ml-auto bg-green-600 text-white' : 'bg-lumina-secondary text-lumina-foreground'}`}
              >
                {m.text}
              </div>
            ))}
            {messages.length === 0 && (
              <div className="rounded-2xl bg-lumina-secondary p-3 text-xs text-lumina-muted-foreground">
                {!chat && <p className="font-semibold text-lumina-foreground">Start a conversation</p>}
                <p className={!chat ? 'mt-1' : ''}>
                {chat
                  ? 'No messages yet — ask the college a question.'
                  : 'Send your first message and a college chat thread will be created.'}
                </p>
              </div>
            )}
          </div>
          <ChatInput onSend={handleSendChat} />
        </div>
      )}

      <Modal
        open={confirmAction === 'withdraw'}
        onClose={() => setConfirmAction(null)}
        title="Withdraw application?"
      >
        <p className="text-sm text-lumina-muted-foreground">
          Withdraw this application and request a refund of the application fee (60% per AARVETHU
          policy)? This cannot be undone.
        </p>
        <div className="mt-5 flex justify-end gap-2">
          <Btn variant="ghost" onClick={() => setConfirmAction(null)}>Keep application</Btn>
          <Btn tone="danger" disabled={withdraw.isPending} onClick={performWithdraw}>
            {withdraw.isPending ? 'Withdrawing…' : 'Withdraw application'}
          </Btn>
        </div>
      </Modal>

      <Modal
        open={confirmAction === 'cancel'}
        onClose={() => setConfirmAction(null)}
        title="Cancel admission?"
      >
        <p className="text-sm text-lumina-muted-foreground">
          Request admission cancellation within the college&apos;s{' '}
          {cancelEligibility?.cancellation_days ?? 'configured'}-day window? The admission-fee
          refund request will follow the college policy.
        </p>
        <div className="mt-5 flex justify-end gap-2">
          <Btn variant="ghost" onClick={() => setConfirmAction(null)}>Keep admission</Btn>
          <Btn tone="danger" disabled={cancelAdmission.isPending} onClick={performCancelAdmission}>
            {cancelAdmission.isPending ? 'Submitting…' : 'Request cancellation'}
          </Btn>
        </div>
      </Modal>

      {/* ─── Payment modal (preserved verbatim) ────────────────────────────── */}
      <PaymentModal
        payOpen={payOpen}
        onClose={() => setPayOpen(null)}
        meta={payMeta}
        policyExcerpt={refundDoc?.content?.split('\n\n')[1]}
        termsVersion={termsDoc?.version}
        refundVersion={refundDoc?.version}
      />

      {/* ─── Offer review modal (preserved verbatim) ───────────────────────── */}
      <Modal open={offerModalOpen} onClose={() => setOfferModalOpen(false)} title="Review Offer" wide>
        <div className="space-y-2 text-sm">
          <p>
            <b>College: </b>
            {app.college_name} ({college?.college_code || '—'})
          </p>
          <p>
            <b>Course: </b>
            {app.course_name}
          </p>
          <p>
            <b>Application: </b>
            {app.app_number}
          </p>
          <p>
            <b>Admission fee: </b>
            {fmtMoney(admissionFee)}
          </p>
          <p>
            <b>Admission cancellation window: </b>
            {college?.admission?.admission_cancellation_days
              ? `${college.admission.admission_cancellation_days} days from payment date`
              : 'Not specified by this college'}
          </p>
          {refundDoc?.content?.split('\n\n')[1] && (
            <p className="border-t border-lumina-border pt-2 text-xs text-lumina-muted-foreground">
              {refundDoc.content.split('\n\n')[1]}
            </p>
          )}
          {!hasCurrentKyc && (
            <p className="flex items-start gap-1.5 border-t border-lumina-border pt-2 text-xs text-amber-700">
              <I.Alert size={13} className="mt-0.5 shrink-0" />
              You haven&apos;t uploaded a KYC document yet. You can upload it next; the college needs
              it to verify your admission.
            </p>
          )}
        </div>
        <div className="flex gap-2 mt-4">
          <Btn variant="ghost" onClick={() => setOfferModalOpen(false)}>
            Not yet
          </Btn>
          <Btn onClick={handleAcceptOffer}>Accept Offer & Continue</Btn>
        </div>
      </Modal>

      {/* ─── KYC gate at offer acceptance (soft — user-directed 2026-10-29) ── */}
      <Modal open={kycGateOpen} onClose={() => setKycGateOpen(false)} title="KYC document needed">
        <div className="space-y-3 text-sm text-lumina-muted-foreground">
          <p className="text-lumina-foreground">
            The college needs a government-issued ID to verify your admission. Upload it now, or
            continue and add it later from your profile.
          </p>
          <p className="text-xs">
            Accepted without a document? You can still upload it any time from{' '}
            <b>Profile → KYC Documents</b>.
          </p>
        </div>
        <div className="mt-5 flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
          <Btn variant="ghost" onClick={() => setKycGateOpen(false)}>
            Go back
          </Btn>
          <Btn
            tone="trust"
            variant="outline"
            onClick={() => {
              setKycGateOpen(false);
              setKycDialogOpen(true);
            }}
          >
            Upload KYC document
          </Btn>
          <Btn
            tone="trust"
            disabled={acceptOffer.isPending}
            onClick={() => {
              setKycGateOpen(false);
              doAcceptOffer();
            }}
          >
            Continue anyway
          </Btn>
        </div>
      </Modal>

      <KycUploadDialog
        open={kycDialogOpen}
        onClose={() => setKycDialogOpen(false)}
        onUploaded={() => {
          setKycDialogOpen(false);
          doAcceptOffer();
        }}
      />
    </StudentCard>
  );
};
