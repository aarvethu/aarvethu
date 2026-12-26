// status-badge.tsx — single enum→label+colour map using locked AA pairs.
import React from 'react';

type Tone = 'verified' | 'info' | 'pending' | 'action' | 'danger' | 'neutral';

const PAIRS: Record<Tone, string> = {
  verified: 'bg-[#D3F1E3] text-[#0A5C3D]',
  info: 'bg-[#DDE8FF] text-[#0052CC]',
  pending: 'bg-[#FFEDB0] text-[#0F1B3D]',
  action: 'bg-[#FFE2CF] text-[#9A3412]',
  danger: 'bg-[#FEE2E2] text-[#991B1B]',
  neutral: 'bg-[#F1F5F9] text-[#475569]',
};

const TONE_BY_STATUS: Record<string, Tone> = {
  // verified / done
  verified: 'verified', approved: 'verified', accepted: 'verified', resolved: 'verified',
  completed: 'verified', paid: 'verified', active: 'verified', redeemed: 'verified',
  published: 'verified', settled: 'verified', confirmed: 'verified', upheld: 'verified',
  // informational
  draft: 'info', new: 'info', requested: 'info', in_review: 'info', shortlisted: 'info',
  issued: 'info', contacted: 'info', open: 'info', scheduled: 'info', matched: 'info',
  // waiting / pending
  pending: 'pending', awaiting: 'pending', under_review: 'pending', acknowledged: 'pending',
  correction_requested: 'pending', review: 'pending', queued: 'pending', due: 'pending',
  pending_moderation: 'pending', pending_review: 'pending',
  // needs action / overdue
  action_required: 'action', overdue: 'action', urgent: 'action', escalated: 'action',
  expired: 'action', stale: 'action', breach: 'action', correction: 'action',
  // negative
  rejected: 'danger', declined: 'danger', failed: 'danger', banned: 'danger',
  suspended: 'danger', reversed: 'danger', fraud: 'danger', disabled: 'danger',
  reported: 'danger', revoked: 'danger',
  refunded: 'neutral',
  // neutral
  hidden: 'neutral', archived: 'neutral', withdrawn: 'neutral', cancelled: 'neutral', inactive: 'neutral',
  closed: 'neutral', superseded: 'neutral', ignored: 'neutral', unmatched: 'neutral',
};

const LABELS: Record<string, string> = {
  correction_requested: 'Correction requested',
  under_review: 'Under review',
  in_review: 'In review',
  action_required: 'Action required',
  forwarded_external: 'Forwarded externally',
};

export function statusTone(status: string): Tone {
  return TONE_BY_STATUS[String(status || '').trim().toLowerCase()] ?? 'neutral';
}

export function statusLabel(status: string): string {
  const key = String(status || '').trim().toLowerCase();
  if (LABELS[key]) return LABELS[key];
  if (!key) return 'Unknown';
  const words = key.replace(/[_-]+/g, ' ');
  return words.charAt(0).toUpperCase() + words.slice(1);
}

export function StatusBadge({
  status,
  label,
  className = '',
}: {
  status: string;
  label?: string;
  className?: string;
}) {
  const tone = statusTone(status);
  return (
    <span
      className={`inline-flex shrink-0 items-center whitespace-nowrap rounded-full px-2.5 py-0.5 text-[11px] font-semibold ${PAIRS[tone]} ${className}`}
    >
      {label ?? statusLabel(status)}
    </span>
  );
}
