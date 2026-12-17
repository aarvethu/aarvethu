// PaymentModal — ported from reference PaymentModal (lines 923–935).
// Used for both application fee (1 consent) and admission fee (3 consents).
// Submits POST /payments with the real payment service (mock gateway falls back
// per AGENTS.md §3.2 until Razorpay sandbox credentials land).
'use client';
import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { T, C } from '@/lib/tokens';
import { Btn, Modal, TInput, TSelect, DemoTag } from '@/components/ui';
import { usePay } from '@/features/admissions/hooks';
import { useToast } from '@/lib/toast-context';
import { fmtMoney } from '@/lib/admissions-constants';

export interface PayMeta {
  collegeName: string;
  courseName: string;
  appNumber: string;
  cancellationDays?: number;
  deadline?: string;
}

export const PaymentModal: React.FC<{
  payOpen: { type: 'application_fee' | 'admission_fee'; amount: number; applicationId: string } | null;
  onClose: () => void;
  onSuccess?: () => void;
  meta?: PayMeta;
  // Terms/refund policy excerpt (fetched by parent from /legal endpoints).
  policyExcerpt?: string;
  termsVersion?: string;
  refundVersion?: string;
}> = ({ payOpen, onClose, onSuccess, meta, policyExcerpt, termsVersion, refundVersion }) => {
  const [method, setMethod] = useState('UPI');
  const [outcome, setOutcome] = useState('success');
  const [processing, setProcessing] = useState(false);
  const [c1, setC1] = useState(false);
  const [c2, setC2] = useState(false);
  const [c3, setC3] = useState(false);
  const [showPolicy, setShowPolicy] = useState(false);
  const pay = usePay();
  const { notify } = useToast();
  const router = useRouter();

  if (!payOpen) return null;
  const isAdmission = payOpen.type === 'admission_fee';
  const allConsent = isAdmission ? c1 && c2 && c3 : c1;

  function complete() {
    if (processing) return;
    setProcessing(true);
    pay.mutate(
      {
        application_id: payOpen!.applicationId,
        type: payOpen!.type,
        method,
        outcome,
        consent: allConsent,
      },
      {
        onSuccess: (result) => {
          setProcessing(false);
          if (result.status === 'failed' || outcome === 'failure') {
            notify('Payment failed (Demo). You can retry.');
          } else {
            notify('Payment successful (Demo/Sandbox). Receipt ready to download.');
          }
          onClose();
          onSuccess?.();
        },
        onError: (err) => {
          setProcessing(false);
          notify(err.message || 'Payment failed.');
        },
      },
    );
  }

  return (
    <Modal
      open={!!payOpen}
      onClose={onClose}
      title={isAdmission ? 'Review Offer & Pay Admission Fee' : 'Pay Now'}
      wide={isAdmission}
    >
      <DemoTag />
      <p className="text-xs font-semibold mt-2" style={{ color: C.danger }}>
        Payment Sandbox — No Real Money
      </p>
      {isAdmission && meta && (
        <div className="rounded-xl p-3 my-3 text-xs space-y-1" style={{ background: T.sand }}>
          <p>
            <b>College: </b>
            {meta.collegeName}
          </p>
          <p>
            <b>Course: </b>
            {meta.courseName}
          </p>
          <p>
            <b>Application: </b>
            {meta.appNumber}
          </p>
          <p>
            <b>Cancellation window: </b>
            {meta.cancellationDays
              ? `${meta.cancellationDays} days from payment date, subject to college refund policy`
              : 'Not specified by this college — check Refund Policy for default terms.'}
          </p>
          <p>
            <b>Payment deadline: </b>
            {meta.deadline || 'Not specified'}
          </p>
        </div>
      )}
      <p className="text-sm mt-3 mb-4">
        Amount due: <span className="font-bold">{fmtMoney(payOpen.amount)}</span>
        <span className="text-xs" style={{ color: C.faint }}>
          {' '}
          {isAdmission
            ? '(sandbox — no real money)'
            : '(the college\'s listed fee — AARVETHU\'s charge is deducted from it; sandbox — no real money)'}
        </span>
      </p>
      <div className="flex gap-2 mb-3">
        {['UPI', 'Card', 'Net Banking'].map((m) => (
          <button
            key={m}
            onClick={() => setMethod(m)}
            className="flex-1 rounded-xl py-2 text-xs font-semibold"
            style={{
              background: method === m ? T.jade : '#f1ede1',
              color: method === m ? '#fff' : T.charcoal,
            }}
          >
            {m}
          </button>
        ))}
      </div>
      {method === 'UPI' && <TInput placeholder="yourname@upi" className="mb-2" />}
      {method === 'Card' && (
        <div className="space-y-2 mb-2">
          <TInput placeholder="Card number (any digits)" />
          <div className="flex gap-2">
            <TInput placeholder="MM/YY" />
            <TInput placeholder="CVV" />
          </div>
        </div>
      )}
      {method === 'Net Banking' && (
        <TSelect className="mb-2">
          {['Select bank (demo)', 'SBI', 'HDFC', 'ICICI', 'Axis'].map((b) => (
            <option key={b}>{b}</option>
          ))}
        </TSelect>
      )}
      <div className="flex items-center gap-3 text-xs mb-3" style={{ color: C.body }}>
        <span>Simulate outcome:</span>
        <label className="flex items-center gap-1">
          <input type="radio" checked={outcome === 'success'} onChange={() => setOutcome('success')} />
          Success
        </label>
        <label className="flex items-center gap-1">
          <input type="radio" checked={outcome === 'failure'} onChange={() => setOutcome('failure')} />
          Failure
        </label>
      </div>
      {policyExcerpt && (
        <div className="rounded-xl p-3 mb-3" style={{ background: T.sand }}>
          <button
            type="button"
            onClick={() => setShowPolicy(!showPolicy)}
            className="text-xs font-semibold underline"
            style={{ color: T.jade }}
          >
            {showPolicy ? 'Hide' : 'View'} Terms & Refund Policy (v{termsVersion}/v{refundVersion})
          </button>
          {showPolicy && (
            <div className="text-[11px] mt-2 max-h-24 overflow-y-auto" style={{ color: C.body }}>
              {policyExcerpt}
            </div>
          )}
        </div>
      )}
      {isAdmission ? (
        <div className="space-y-2 mt-2">
          <label className="flex items-start gap-2 text-xs">
            <input type="checkbox" checked={c1} onChange={(e) => setC1(e.target.checked)} className="mt-0.5" />
            I have read and agree to the{' '}
            <span
              role="link"
              tabIndex={0}
              onClick={(e) => {
                e.preventDefault();
                e.stopPropagation();
                router.push('/terms');
              }}
              className="underline cursor-pointer"
              style={{ color: T.trust }}
            >
              Admission Payment Terms &amp; Conditions
            </span>
            .
          </label>
          <label className="flex items-start gap-2 text-xs">
            <input type="checkbox" checked={c2} onChange={(e) => setC2(e.target.checked)} className="mt-0.5" />
            I have read and understood the Refund & Cancellation Policy.
          </label>
          <label className="flex items-start gap-2 text-xs">
            <input type="checkbox" checked={c3} onChange={(e) => setC3(e.target.checked)} className="mt-0.5" />
            I understand that payment does not guarantee admission where applicable.
          </label>
        </div>
      ) : (
        <label className="flex items-start gap-2 text-xs mt-2">
          <input type="checkbox" checked={c1} onChange={(e) => setC1(e.target.checked)} className="mt-0.5" />
          I have read and agree to the{' '}
          <span
            role="link"
            tabIndex={0}
            onClick={(e) => {
              e.preventDefault();
              e.stopPropagation();
              router.push('/terms');
            }}
            className="underline cursor-pointer"
            style={{ color: T.trust }}
          >
            Terms &amp; Conditions
          </span>{' '}
          and{' '}
          <span
            role="link"
            tabIndex={0}
            onClick={(e) => {
              e.preventDefault();
              e.stopPropagation();
              router.push('/refund-policy');
            }}
            className="underline cursor-pointer"
            style={{ color: T.trust }}
          >
            Refund Policy
          </span>
          .
        </label>
      )}
      <div className="flex gap-2">
        <Btn variant="ghost" onClick={onClose}>
          Cancel
        </Btn>
        <Btn className="flex-1" disabled={!allConsent || processing} onClick={complete}>
          {processing ? 'Processing…' : `Pay ${fmtMoney(payOpen.amount)}`}
        </Btn>
      </div>
    </Modal>
  );
};
