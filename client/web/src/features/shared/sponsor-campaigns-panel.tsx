'use client';
// features/shared/sponsor-campaigns-panel.tsx — shared Super Admin / Support
// sponsor campaign moderation queue (V16, migration 117). Approve makes the
// campaign scheduled or live; reject returns the reserved budget to the
// college wallet. One component for both consoles (scope picks the hook set).
import { useState } from 'react';
import { Btn, EmptyState, Field, Modal, TInput } from '@/components/ui';
import { I } from '@/components/ui/icons';
import { FlowGuide } from '@/components/flow-guide';
import {
  StudentCard,
  StudentCardContent,
  StudentCardHeader,
} from '@/components/ui/student-card';
import {
  StudentBadge,
  StudentInlineError,
  StudentSkeleton,
} from '@/components/ui/student-feedback';
import { useToast } from '@/lib/toast-context';
import {
  useAdminSponsorCampaigns,
  useModerateSponsorCampaign,
  type AdminSponsorCampaign,
} from '@/features/admin/hooks';
import {
  useSupportSponsorCampaigns,
  useSupportModerateCampaign,
} from '@/features/support/hooks';

// AY 2027–28 advertisement products plus the legacy V16 placements a stored
// campaign may still carry.
const PLACEMENT_LABEL: Record<string, string> = {
  sponsored_search: 'Sponsored search',
  course_promotion: 'Course promotion',
  regional_promotion: 'Regional promotion',
  homepage_featured: 'Homepage featured',
  premium_homepage_banner: 'Premium homepage banner',
  search_top: 'Search top (legacy)',
  college_card: 'College card (legacy)',
  homepage_premium: 'Homepage (legacy)',
};

const STATUS: Record<string, { label: string; variant: 'success' | 'warning' | 'danger' | 'info' }> = {
  pending_moderation: { label: 'In review', variant: 'warning' },
  scheduled: { label: 'Scheduled', variant: 'info' },
  active: { label: 'Live', variant: 'success' },
  paused: { label: 'Paused', variant: 'warning' },
  rejected: { label: 'Rejected', variant: 'danger' },
  completed: { label: 'Completed', variant: 'info' },
  cancelled: { label: 'Cancelled', variant: 'info' },
};

export function SponsorCampaignsPanel({
  enabled = true,
  scope = 'admin',
}: {
  enabled?: boolean;
  scope?: 'admin' | 'support';
}) {
  const { notify } = useToast();
  const [filter, setFilter] = useState<'pending_moderation' | 'all'>('pending_moderation');
  const [target, setTarget] = useState<AdminSponsorCampaign | null>(null);
  const [note, setNote] = useState('');
  const [error, setError] = useState('');
  const adminQueue = useAdminSponsorCampaigns(enabled, filter);
  const supportQueue = useSupportSponsorCampaigns(enabled, filter);
  const queue = scope === 'support' ? supportQueue : adminQueue;
  const adminModerate = useModerateSponsorCampaign();
  const supportModerate = useSupportModerateCampaign();
  const moderate = scope === 'support' ? supportModerate : adminModerate;
  const rows = queue.data?.campaigns ?? [];

  function decide(decision: 'approve' | 'reject') {
    if (!target) return;
    setError('');
    moderate.mutate(
      { id: target.id, decision, note },
      {
        onSuccess: (res) => {
          notify(
            decision === 'approve'
              ? `Campaign ${res.status === 'active' ? 'is live' : 'scheduled'}.`
              : `Campaign rejected. ${res.released} credits returned.`,
          );
          setTarget(null);
          setNote('');
        },
        onError: (err) =>
          setError(err instanceof Error ? err.message : 'Could not moderate the campaign.'),
      },
    );
  }

  return (
    <StudentCard>
      <StudentCardHeader>
        <div className="flex flex-wrap items-center justify-between gap-2">
          <p className="flex items-center gap-2 text-sm font-medium">
            <I.Rocket size={16} /> Sponsor campaigns
          </p>
          <FlowGuide scene="admin" compact />
        </div>
        <div className="mt-3 flex flex-wrap gap-2">
          {(
            [
              ['pending_moderation', 'In review'],
              ['all', 'All'],
            ] as const
          ).map(([id, label]) => (
            <Btn
              key={id}
              size="sm"
              variant={filter === id ? 'solid' : 'outline'}
              onClick={() => setFilter(id)}
            >
              {label}
            </Btn>
          ))}
        </div>
      </StudentCardHeader>
      <StudentCardContent className="space-y-3">
        {queue.error && (
          <StudentInlineError>
            {queue.error instanceof Error ? queue.error.message : 'Unable to load campaigns.'}
          </StudentInlineError>
        )}
        {queue.isLoading ? (
          <StudentSkeleton className="h-24 rounded-2xl" />
        ) : rows.length === 0 ? (
          <EmptyState
            title="Queue clear"
            description="New college campaigns appear here for review."
            icon={<I.CheckCircle size={28} />}
          />
        ) : (
          rows.map((c) => {
            const meta = STATUS[c.status] ?? { label: c.status, variant: 'info' as const };
            return (
              <div
                key={c.id}
                className="rounded-2xl border border-lumina-border bg-lumina-secondary p-4"
              >
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div className="min-w-0">
                    <p className="truncate text-sm font-semibold text-lumina-foreground">
                      {c.name}
                    </p>
                    <p className="mt-0.5 text-[11px] text-lumina-muted-foreground">
                      {c.college_name || c.college_id} · {PLACEMENT_LABEL[c.placement] || c.placement}
                    </p>
                  </div>
                  <StudentBadge variant={meta.variant} appearance="solid">{meta.label}</StudentBadge>
                </div>
                <div className="mt-3 grid grid-cols-2 gap-2 text-xs sm:grid-cols-4">
                  <span><b className="text-lumina-foreground">{c.budget_credits}</b> <span className="text-lumina-muted-foreground">budget</span></span>
                  <span><b className="text-lumina-foreground">{c.spent_credits}</b> <span className="text-lumina-muted-foreground">spent</span></span>
                  <span><b className="text-lumina-foreground">{c.click_price}</b> <span className="text-lumina-muted-foreground">cr / click</span></span>
                  <span className="text-lumina-muted-foreground">{c.start_date} → {c.end_date}</span>
                </div>
                {(c.target_state || c.target_course) && (
                  <p className="mt-2 text-[11px] text-lumina-muted-foreground">
                    Audience: {[c.target_state, c.target_course].filter(Boolean).join(' · ')}
                  </p>
                )}
                {c.moderation_note && (
                  <p className="mt-1 text-[11px] text-lumina-muted-foreground">
                    Note: {c.moderation_note}
                  </p>
                )}
                {c.status === 'pending_moderation' && (
                  <div className="mt-3">
                    <Btn
                      size="sm"
                      onClick={() => {
                        setTarget(c);
                        setNote('');
                        setError('');
                      }}
                    >
                      Review
                    </Btn>
                  </div>
                )}
              </div>
            );
          })
        )}
      </StudentCardContent>

      <Modal
        open={target !== null}
        onClose={() => setTarget(null)}
        title="Review campaign"
        wide
      >
        {target && (
          <div className="space-y-3">
            <p className="text-sm font-semibold text-lumina-foreground">{target.name}</p>
            <p className="text-xs text-lumina-muted-foreground">
              {target.college_name || target.college_id} · {PLACEMENT_LABEL[target.placement] || target.placement} ·{' '}
              {target.budget_credits} credits · {target.start_date} → {target.end_date}
            </p>
            {error && <StudentInlineError>{error}</StudentInlineError>}
            <Field label="Moderation note" hint="Shown to the college">
              <TInput
                value={note}
                onChange={(e) => setNote(e.target.value)}
                placeholder="Optional note"
                maxLength={500}
              />
            </Field>
            <div className="flex flex-wrap justify-end gap-2">
              <Btn
                size="sm"
                tone="danger"
                variant="outline"
                disabled={moderate.isPending}
                onClick={() => decide('reject')}
              >
                Reject
              </Btn>
              <Btn
                size="sm"
                tone="action"
                disabled={moderate.isPending}
                onClick={() => decide('approve')}
              >
                {moderate.isPending ? 'Saving…' : 'Approve'}
              </Btn>
            </div>
          </div>
        )}
      </Modal>
    </StudentCard>
  );
}
