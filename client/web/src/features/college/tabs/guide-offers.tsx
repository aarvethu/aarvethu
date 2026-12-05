// features/college/tabs/guide-offers.tsx — the college console Guide Offers
// tab (migration 099, V4.0 §08/§09). Lists guide fee-concession offers and
// records the college verdict. Functional copy only.
'use client';
import { useState } from 'react';
import { Card, Btn, TInput, Modal, EmptyState } from '@/components/ui';
import { StudentBadge, StudentSkeleton, StudentInlineError } from '@/components/ui/student-feedback';
import { useCollegeGuideOffers, useGuideOfferVerdict } from '../guide-offers-hooks';
import type { GuideOffer, GuideOfferFilter } from '../guide-offers-hooks';
import { T, C } from '@/lib/tokens';
import { I } from '@/components/ui/icons';

function rupees(n: number) {
  return `₹${n.toLocaleString('en-IN')}`;
}

function statusVariant(s: GuideOffer['status']) {
  if (s === 'approved') return 'success' as const;
  if (s === 'rejected') return 'danger' as const;
  if (s === 'pending') return 'info' as const;
  return 'info' as const;
}

function OfferCard({
  offer,
  notify,
}: {
  offer: GuideOffer;
  notify: (m: string) => void;
}) {
  const verdict = useGuideOfferVerdict();
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [rejectOpen, setRejectOpen] = useState(false);
  const [reason, setReason] = useState('');
  const [reasonError, setReasonError] = useState('');

  const pending = offer.status === 'pending';

  function decide(decision: 'approve' | 'reject') {
    verdict.mutate(
      { id: offer.id, decision, reason },
      {
        onSuccess: () => {
          notify(decision === 'approve' ? 'Offer approved.' : 'Offer rejected.');
          setConfirmOpen(false);
          setRejectOpen(false);
          setReason('');
        },
        onError: () => {},
      },
    );
  }

  return (
    <Card className="p-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <p className="text-sm font-semibold" style={{ color: T.midnight }}>
            {offer.guide_name}
          </p>
          <p className="text-xs" style={{ color: C.muted }}>
            {offer.course_label}
            {offer.department ? ` · ${offer.department}` : ''}
          </p>
        </div>
        <StudentBadge variant={statusVariant(offer.status)}>{offer.status}</StudentBadge>
      </div>

      <div className="mt-3 grid grid-cols-1 gap-2 text-xs sm:grid-cols-3">
        <div>
          <p className="text-[10px] font-bold uppercase tracking-wide" style={{ color: C.muted }}>Official fee</p>
          <p className="font-semibold" style={{ color: T.midnight }}>{rupees(offer.official_fee)}</p>
        </div>
        <div>
          <p className="text-[10px] font-bold uppercase tracking-wide" style={{ color: C.muted }}>Concession</p>
          <p className="font-semibold" style={{ color: T.growth }}>{rupees(offer.concession_amount)}</p>
        </div>
        <div>
          <p className="text-[10px] font-bold uppercase tracking-wide" style={{ color: C.muted }}>Student payable</p>
          <p className="font-semibold" style={{ color: T.midnight }}>{rupees(offer.student_payable_fee)}</p>
        </div>
      </div>

      <p className="mt-2 text-xs" style={{ color: C.body }}>
        Valid {offer.validity_from} → {offer.validity_to}
      </p>

      {offer.terms && (
        <p className="mt-2 whitespace-pre-line text-xs" style={{ color: C.body }}>{offer.terms}</p>
      )}

      {offer.proof_url && offer.proof_file_name && (
        <a
          href={offer.proof_url}
          target="_blank"
          rel="noreferrer"
          className="mt-2 inline-flex items-center gap-1 text-xs font-semibold underline"
          style={{ color: T.trust }}
        >
          <I.File size={14} /> {offer.proof_file_name}
        </a>
      )}

      {offer.status === 'rejected' && offer.decision_reason && (
        <p className="mt-2 text-xs" style={{ color: '#E11D48' }}>Reason: {offer.decision_reason}</p>
      )}

      {pending && (
        <div className="mt-3 flex flex-col gap-2 sm:flex-row">
          <Btn
            className="w-full !text-xs sm:w-auto"
            disabled={verdict.isPending}
            onClick={() => setConfirmOpen(true)}
          >
            Approve
          </Btn>
          <Btn
            variant="outline"
            className="w-full !text-xs sm:w-auto"
            disabled={verdict.isPending}
            onClick={() => setRejectOpen(true)}
          >
            Reject
          </Btn>
        </div>
      )}

      <Modal open={confirmOpen} onClose={() => setConfirmOpen(false)} title="Approve offer">
        <p className="text-sm" style={{ color: C.body }}>
          Approve {rupees(offer.concession_amount)} off {offer.course_label} for {offer.guide_name}?
        </p>
        {verdict.error && <StudentInlineError className="mt-3">{verdict.error.message}</StudentInlineError>}
        <div className="mt-4 flex gap-2">
          <Btn disabled={verdict.isPending} onClick={() => decide('approve')}>
            {verdict.isPending ? 'Approving…' : 'Confirm'}
          </Btn>
          <Btn variant="outline" onClick={() => setConfirmOpen(false)}>Cancel</Btn>
        </div>
      </Modal>

      <Modal open={rejectOpen} onClose={() => setRejectOpen(false)} title="Reject offer">
        <TInput
          value={reason}
          onChange={(e) => { setReason(e.target.value); setReasonError(''); }}
          placeholder="Reason (required)"
        />
        {reasonError && <StudentInlineError className="mt-2">{reasonError}</StudentInlineError>}
        {verdict.error && <StudentInlineError className="mt-2">{verdict.error.message}</StudentInlineError>}
        <div className="mt-4 flex gap-2">
          <Btn
            disabled={verdict.isPending}
            onClick={() => {
              if (!reason.trim()) { setReasonError('A reason is required to reject an offer'); return; }
              decide('reject');
            }}
          >
            {verdict.isPending ? 'Rejecting…' : 'Confirm'}
          </Btn>
          <Btn variant="outline" onClick={() => setRejectOpen(false)}>Cancel</Btn>
        </div>
      </Modal>
    </Card>
  );
}

export function GuideOffersTab({ notify }: { notify: (m: string) => void }) {
  const [filter, setFilter] = useState<GuideOfferFilter>('pending');
  const { data, isLoading, error, refetch, isFetching } = useCollegeGuideOffers(filter);

  return (
    <div className="space-y-3">
      <div className="flex items-center justify-between gap-2">
        <div className="flex gap-1 rounded-xl p-1" style={{ background: '#F1F5F9' }}>
          {(['pending', 'decided'] as const).map((f) => (
            <button
              key={f}
              onClick={() => setFilter(f)}
              className={`rounded-lg px-3 py-1.5 text-xs font-semibold capitalize ${filter === f ? 'bg-white shadow-sm' : ''}`}
              style={{ color: filter === f ? T.midnight : C.muted }}
            >
              {f}
            </button>
          ))}
        </div>
        <Btn variant="ghost" className="!text-xs" disabled={isFetching} onClick={() => refetch()}>
          Refresh
        </Btn>
      </div>

      {isLoading && <StudentSkeleton className="h-40 rounded-2xl" />}
      {error && <StudentInlineError>{error.message}</StudentInlineError>}
      {!isLoading && !error && data && data.length === 0 && (
        <EmptyState title={filter === 'pending' ? 'No pending offers' : 'No decided offers'} />
      )}
      {data?.map((offer) => <OfferCard key={offer.id} offer={offer} notify={notify} />)}
    </div>
  );
}
