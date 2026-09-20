// features/student/application-card.tsx — redesigned "Track your progress" card
// (student applications tracker, doc §6.1i). A DITTO of the reference tracker
// image, replacing the retired components/application-card.tsx (its only prior
// consumer). Every visible value is REAL — status, college/city/pin, course,
// app number, deadline, timeline dates, document count, offer date — no invented
// figures (AGENTS.md §3.4). All prior behavior is preserved verbatim: withdraw,
// receipts + admission letter (jspdf), cancel-admission window, documents panel,
// per-app college chat, PaymentModal, and the offer-review modal.
'use client';
import { useState } from 'react';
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
  useApplications,
  useDocuments,
  usePayments,
  useRefunds,
  useWithdraw,
  useCancelAdmission,
  useAcceptOffer,
  useTimeline,
  useDocumentView,
  type ApplicationListItem,
  type Payment,
  type TimelineEntry,
} from '@/features/admissions/hooks';
import { useChats, useChatMessages, useSendChat } from '@/features/engagement/hooks';
import { useCollegeDetail } from '@/hooks/use-college-detail';
import { PaymentModal, PayMeta } from '@/components/payment-modal';
import {
  STATUS_LABEL,
  CARD_STATUS_PILL,
  stageState,
  fmtMoney,
  fmtDateShort,
  daysUntil,
  todayStr,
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
}> = ({ app, focused }) => {
  const { user } = useAuth();
  const { notify } = useToast();
  const [payOpen, setPayOpen] = useState<PayOpen | null>(null);
  const [offerModalOpen, setOfferModalOpen] = useState(false);
  const [docOpen, setDocOpen] = useState(false);
  const [chatOpen, setChatOpen] = useState(false);
  const [detailsOpen, setDetailsOpen] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);

  const { data: college } = useCollegeDetail(app.college_id);
  const { data: docsData } = useDocuments(app.id);
  const { data: payData } = usePayments(app.id);
  const { data: refundsData } = useRefunds();
  const { data: chatsData } = useChats();
  const { data: timelineData } = useTimeline(app.id);
  const withdraw = useWithdraw();
  const cancelAdmission = useCancelAdmission();
  const acceptOffer = useAcceptOffer();
  const viewDoc = useDocumentView();
  const sendChat = useSendChat();

  const { data: refundDoc } = useLegalDoc('refund_policy');
  const { data: termsDoc } = useLegalDoc('terms');

  const course = college?.courses.find((x) => x.id === app.course_id);
  const documents = docsData?.documents || [];
  const payments = payData?.payments || [];
  const timeline: TimelineEntry[] = timelineData?.timeline || [];
  const refunds = (refundsData?.refund_requests || []).filter(
    (r) => r.application_id === app.id,
  );

  const chat = (chatsData?.chats || []).find((ch) => ch.college_id === app.college_id);
  const { data: messagesData } = useChatMessages(chatOpen ? chat?.id : undefined);
  const messages = messagesData?.messages || [];

  const { data: appsData } = useApplications();
  const hasConfirmedElsewhere = (appsData?.applications || []).some(
    (x) => x.status === 'confirmed' && x.id !== app.id,
  );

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
  for (const t of timeline) {
    if (!(t.status in timelineDates)) timelineDates[t.status] = t.created_at;
  }
  const offerEntry = timeline.find((t) => t.status === 'offer');
  const { stages, correction } = stageState(app.status, timelineDates);

  const admissionFee = course ? Math.round(course.fees.tuition * 0.1) : 0;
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
      `Admission confirmed: ${todayStr()}`,
      '',
      'This letter confirms your seat is reserved pending any final college formalities.',
      '',
      'AARVETHU Sandbox Admission Letter.',
    ];
  }

  function handleWithdraw() {
    if (
      !confirm(
        'Withdraw this application and request a refund of the application fee (50% per AARVETHU policy)? This cannot be undone.',
      )
    )
      return;
    withdraw.mutate(app.id, {
      onError: (err) => notify(err.message),
    });
  }

  function handleCancelAdmission() {
    const days = cancelEligibility?.cancellation_days;
    if (
      !confirm(
        `Request admission cancellation? You are within ${days}-day cancellation window for ${app.college_name}.`,
      )
    )
      return;
    cancelAdmission.mutate(app.id, {
      onSuccess: () => notify('Cancellation & refund request submitted.'),
      onError: (err) => notify(err.message),
    });
  }

  function handleAcceptOffer() {
    acceptOffer.mutate(app.id, {
      onSuccess: () => {
        setOfferModalOpen(false);
        setPayOpen({ type: 'admission_fee', amount: admissionFee, applicationId: app.id });
      },
      onError: (err) => notify(err.message),
    });
  }

  function handleViewDoc(docId: string) {
    viewDoc.mutate(docId, {
      onSuccess: (res) => window.open(res.url, '_blank'),
      onError: (err) => notify(err.message),
    });
  }

  function handleSendChat(text: string) {
    if (!chat) return;
    sendChat.mutate({ chatId: chat.id, text }, { onError: (err) => notify(err.message) });
  }

  // Kebab actions — every item from the retired card, preserved verbatim.
  const menuItems: { label: string; onClick: () => void; danger?: boolean }[] = [];
  if (!['confirmed', 'rejected', 'withdrawn', 'offer_unavailable'].includes(app.status)) {
    menuItems.push({ label: 'Withdraw & request refund', onClick: handleWithdraw, danger: true });
  }
  if (app.status === 'confirmed' && cancelEligibility?.eligible) {
    menuItems.push({ label: 'Request admission cancellation', onClick: handleCancelAdmission });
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
          <p className="font-bold text-base mt-1.5 truncate" style={{ color: T.ink }}>
            {app.college_name}
          </p>
          {location && (
            <p className="text-xs mt-0.5 flex items-center gap-1 truncate" style={{ color: C.body }}>
              <I.MapPin size={12} color={C.muted} />
              {location}
            </p>
          )}
          <p className="text-xs mt-0.5 truncate" style={{ color: C.body }}>
            {app.course_name}
          </p>
          <p className="text-[11px] mt-0.5 font-medium" style={{ color: C.faint }}>
            Application ID: {app.app_number}
            {app.admission_number && ` · Admission No: ${app.admission_number}`}
          </p>
        </div>

        {/* Right rail: deadline mini-card / offer date, then kebab */}
        <div className="flex flex-col items-end gap-2 shrink-0">
          {app.status === 'offer' || app.status === 'fee_pending' ? (
            offerEntry ? (
              <div className="rounded-xl px-3 py-2 text-right" style={{ background: `${T.growth}0F`, border: `1px solid ${T.growth}33` }}>
                <p className="text-[10px] font-bold uppercase tracking-wide" style={{ color: T.growth }}>
                  Offer issued on
                </p>
                <p className="text-sm font-extrabold" style={{ color: T.ink }}>
                  {fmtDateShort(offerEntry.created_at)}
                </p>
              </div>
            ) : null
          ) : (
            <div
              className="rounded-xl px-3 py-2 text-right min-w-0 sm:min-w-[132px]"
              style={{ background: `${T.trust}0D`, border: `1px solid ${T.trust}26` }}
            >
              <p className="text-[10px] font-bold uppercase tracking-wide flex items-center gap-1 justify-end" style={{ color: T.trust }}>
                <I.Calendar size={11} /> Application deadline
              </p>
              <p className="text-sm font-extrabold" style={{ color: T.ink }}>
                {deadline ? fmtDateShort(deadline) : '—'}
              </p>
              <p className="text-[11px] font-medium" style={{ color: deadlinePassed ? C.danger : T.growth }}>
                {dLeft === null ? 'Deadline not set' : deadlinePassed ? 'Deadline passed' : `${dLeft} days left`}
              </p>
            </div>
          )}

          {menuItems.length > 0 && (
            <div className="relative">
              <button
                onClick={() => setMenuOpen((v) => !v)}
                className="p-2 sm:p-1.5 rounded-lg hover:opacity-80"
                style={{ color: C.muted }}
                aria-label="More actions"
              >
                <I.MoreHorizontal size={18} />
              </button>
              {menuOpen && (
                <>
                  <div className="fixed inset-0 z-10" onClick={() => setMenuOpen(false)} />
                  <div
                    className="absolute right-0 z-20 mt-1 w-56 rounded-xl shadow-2xl py-1"
                    style={{ background: '#fff', border: `1px solid ${C.border}` }}
                  >
                    {menuItems.map((m, i) => (
                      <button
                        key={i}
                        onClick={() => {
                          setMenuOpen(false);
                          m.onClick();
                        }}
                        className="w-full text-left px-3 py-2 text-xs hover:opacity-80"
                        style={{ color: m.danger ? C.danger : T.ink }}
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
        <div
          className="mt-3 rounded-xl px-3 py-2 flex items-center gap-2"
          style={{ background: `${T.growth}14`, border: `1px solid ${T.growth}33` }}
        >
          <I.PartyPopper size={16} color={T.growth} />
          <p className="text-sm font-semibold" style={{ color: T.ink }}>
            Congratulations! You&apos;ve received an offer.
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
                  <div
                    className="w-7 h-7 rounded-full flex items-center justify-center"
                    style={{
                      background: s.done ? T.growth : s.current ? '#fff' : C.bubble,
                      border: s.done
                        ? `2px solid ${T.growth}`
                        : s.current
                          ? `2px solid ${correction ? C.danger : T.trust}`
                          : `2px solid ${C.border}`,
                    }}
                  >
                    {s.done ? (
                      <I.Check size={14} color="#fff" />
                    ) : s.current ? (
                      <span
                        className="w-2 h-2 rounded-full"
                        style={{ background: correction ? C.danger : T.trust }}
                      />
                    ) : (
                      <span className="w-2 h-2 rounded-full" style={{ background: C.border }} />
                    )}
                  </div>
                  <p
                    className="text-[10px] mt-1.5 font-semibold text-center leading-tight"
                    style={{ color: s.done || s.current ? T.ink : C.muted }}
                  >
                    {s.label}
                  </p>
                  {s.date && (
                    <p className="text-[9px] mt-0.5" style={{ color: C.faint }}>
                      {fmtDateShort(s.date)}
                    </p>
                  )}
                </div>
                {!isLast && (
                  <div
                    className="flex-1 h-0.5 mx-1 mb-4"
                    style={{ background: stages[i + 1]?.done || s.done ? T.growth : C.border }}
                  />
                )}
              </div>
            );
          })}
        </div>
      </div>

      {/* ─── Footer row: chip buttons + status CTA + View Details + kebab ───── */}
      <div className="mt-5 pt-4 border-t flex flex-wrap items-center gap-2" style={{ borderColor: C.border }}>
        <button
          onClick={() => setDocOpen((v) => !v)}
          className="inline-flex items-center gap-1.5 text-xs font-semibold rounded-xl px-3 py-2 min-h-[40px] hover:opacity-80"
          style={{ background: C.bubble, color: T.ink }}
        >
          <I.File size={13} color={C.muted} />
          Documents / {documents.length} uploaded
          <I.ChevronRight size={13} color={C.muted} />
        </button>
        <button
          onClick={() => setChatOpen((v) => !v)}
          className="inline-flex items-center gap-1.5 text-xs font-semibold rounded-xl px-3 py-2 min-h-[40px] hover:opacity-80"
          style={{ background: C.bubble, color: T.ink }}
        >
          <I.Mail size={13} color={C.muted} />
          Contact College
          <I.ChevronRight size={13} color={C.muted} />
        </button>

        <div className="flex items-center gap-2 ml-auto flex-wrap">
          {showOfferCta && (
            <Btn
              tone="trust"
              className="!text-xs !py-2 !min-h-[40px]"
              disabled={hasConfirmedElsewhere}
              onClick={() =>
                app.offer_accepted_at
                  ? setPayOpen({ type: 'admission_fee', amount: admissionFee, applicationId: app.id })
                  : (setOfferModalOpen(true), refetchCancelEligibility())
              }
            >
              {hasConfirmedElsewhere
                ? 'Admission already secured elsewhere'
                : app.offer_accepted_at
                  ? 'Pay admission fee'
                  : 'Review & Accept Offer'}
            </Btn>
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
              onClick={handleWithdraw}
            >
              Withdraw & request refund
            </Btn>
          )}
          {app.status === 'confirmed' && cancelEligibility?.eligible && (
            <Btn
              variant="outline"
              tone="copper"
              className="!text-xs !py-2 !min-h-[40px] hidden sm:inline-flex"
              onClick={handleCancelAdmission}
            >
              Request admission cancellation
            </Btn>
          )}
        </div>
      </div>

      {/* ─── View Details panel: full real timeline + payments + refunds ───── */}
      {detailsOpen && (
        <div className="mt-4 pt-4 border-t" style={{ borderColor: C.border }}>
          <p className="text-xs font-bold uppercase tracking-wide mb-2" style={{ color: C.muted }}>
            Application timeline
          </p>
          <div className="space-y-2">
            {timeline.length === 0 && (
              <p className="text-xs" style={{ color: C.faint }}>
                No timeline events yet.
              </p>
            )}
            {timeline.map((t) => (
              <div key={t.id} className="flex items-start gap-2 text-xs">
                <StudentBadge variant={studentStatusVariant(t.status)}>
                  {STATUS_LABEL[t.status] || t.status}
                </StudentBadge>
                <div className="min-w-0">
                  {t.note && <p className="truncate" style={{ color: T.ink }}>{t.note}</p>}
                  <p className="text-[10px]" style={{ color: C.faint }}>
                    {fmtDateShort(t.created_at)}
                  </p>
                </div>
              </div>
            ))}
          </div>

          {payments.length > 0 && (
            <>
              <p className="text-xs font-bold uppercase tracking-wide mt-4 mb-2" style={{ color: C.muted }}>
                Payments
              </p>
              <div className="space-y-1.5">
                {payments.map((p) => (
                  <div key={p.id} className="flex items-center justify-between text-xs">
                    <span style={{ color: T.ink }}>
                      {p.type === 'application_fee' ? 'Application fee' : 'Admission fee'} · {fmtMoney(p.amount)}
                    </span>
                    <span className="flex items-center gap-2">
                      <span className="font-mono" style={{ color: C.faint }}>{p.txn_id}</span>
                      <StudentBadge variant={studentStatusVariant(p.status)}>{p.status}</StudentBadge>
                    </span>
                  </div>
                ))}
              </div>
            </>
          )}

          {refunds.length > 0 && (
            <>
              <p className="text-xs font-bold uppercase tracking-wide mt-4 mb-2" style={{ color: C.muted }}>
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

      {/* ─── Documents panel (preserved verbatim) ──────────────────────────── */}
      {docOpen && (
        <div className="mt-4 pt-4 border-t space-y-2" style={{ borderColor: C.border }}>
          {documents.map((d) => (
            <div key={d.id} className="flex items-center justify-between text-xs">
              <span className="flex items-center gap-2">
                <I.File size={13} color={C.faint} />
                {d.name}
              </span>
              <div className="flex items-center gap-2">
                <button onClick={() => handleViewDoc(d.id)} className="underline font-medium" style={{ color: T.jade }}>
                  View
                </button>
                <StudentBadge variant={studentStatusVariant(d.status)}>{d.status}</StudentBadge>
              </div>
            </div>
          ))}
          {documents.length === 0 && (
            <p className="text-xs" style={{ color: C.faint }}>
              No documents uploaded for this application.
            </p>
          )}
        </div>
      )}

      {/* ─── Chat panel (preserved verbatim) ───────────────────────────────── */}
      {chatOpen && (
        <div className="mt-4 pt-4 border-t" style={{ borderColor: C.border }}>
          <div className="max-h-40 overflow-y-auto space-y-2 mb-2">
            {messages.map((m) => (
              <div
                key={m.id}
                className={`text-xs max-w-[80%] rounded-xl px-3 py-1.5 ${m.sender === 'student' ? 'ml-auto' : ''}`}
                style={{
                  background: m.sender === 'student' ? T.jade : '#F1F5F9',
                  color: m.sender === 'student' ? '#fff' : T.charcoal,
                }}
              >
                {m.text}
              </div>
            ))}
            {messages.length === 0 && (
              <p className="text-xs" style={{ color: C.faint }}>
                {chat
                  ? 'No messages yet — ask the college a question.'
                  : 'No messages yet — the thread opens when you send the first message.'}
              </p>
            )}
          </div>
          <ChatInput onSend={handleSendChat} />
        </div>
      )}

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
            <p className="text-xs pt-2 border-t" style={{ borderColor: C.border, color: C.body }}>
              {refundDoc.content.split('\n\n')[1]}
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
    </StudentCard>
  );
};
