// features/college/tabs/sponsor.tsx — the college Sponsorship console
// (user-directed 2026-09-25). Deep-linkable at /college/dashboard?tab=sponsor.
//
// Shows the sponsored-placement status, the shared AARVETHU Credits balance,
// sponsorship spend and the click ledger (organic vs sponsored) with NO student
// identity, plus the sandbox top-up card. Outer cards use StudentCard (32px),
// inner tiles rounded-2xl (AGENTS §3.8b).
'use client';
import { useMemo, useState } from 'react';
import { Btn, EmptyState, Field, Modal, TInput } from '@/components/ui';
import { I } from '@/components/ui/icons';
import { FlowGuide } from '@/components/flow-guide';
import {
  StudentCard,
  StudentCardHeader,
  StudentCardContent,
} from '@/components/ui/student-card';
import {
  StudentBadge,
  StudentInlineError,
  StudentProgress,
  StudentSkeleton,
} from '@/components/ui/student-feedback';
import { PrimaryStatTile } from '@/components/ui/student-stats';
import { useRazorpayTopUp } from '@/lib/payments/razorpay';
import { MockCheckoutDialog } from '@/components/payments/mock-checkout-dialog';
import {
  useSponsorSummary,
  useSponsorCampaigns,
  useCreateSponsorCampaign,
  useSponsorCampaignAction,
  useBillingSummary,
} from '@/features/college/hooks';
import type {
  SponsorClick,
  SponsorSummary,
  SponsorCampaign,
  SponsorPlacement,
  CreateSponsorCampaignInput,
  BillingInvoice,
} from '@/features/college/hooks';
import { useToast } from '@/lib/toast-context';
import { useRouter } from 'next/navigation';
import { InvoiceDialog } from './invoice-dialog';

const SOURCE_LABEL: Record<string, string> = {
  college_card: 'College card',
  profile_view: 'Profile view',
  apply_start: 'Apply start',
};

// Placement labels used before the server price card arrives, or for a
// placement a stored campaign carries that is no longer offered. The live
// list and every click price come from the server (summary.placements, read
// from pricing_master.ad_click_prices) — never hard-coded here.
const PLACEMENT_FALLBACK: Record<string, string> = {
  sponsored_search: 'Sponsored search',
  course_promotion: 'Course promotion',
  regional_promotion: 'Regional promotion',
  homepage_featured: 'Homepage featured college',
  premium_homepage_banner: 'Premium homepage banner',
  search_top: 'Search top (legacy)',
  college_card: 'College card (legacy)',
  homepage_premium: 'Homepage premium (legacy)',
};

// Default top-up floor: the AY 2027–28 minimum credit purchase (₹2,000). The
// live floor arrives in summary.min_credit_purchase.
const FALLBACK_MIN_TOPUP = 2000;

const FALLBACK_MAX_TOPUP = 10000;

const CAMPAIGN_STATUS: Record<
  string,
  { label: string; variant: 'success' | 'warning' | 'danger' | 'info' }
> = {
  pending_moderation: { label: 'In review', variant: 'warning' },
  scheduled: { label: 'Scheduled', variant: 'info' },
  active: { label: 'Live', variant: 'success' },
  paused: { label: 'Paused', variant: 'warning' },
  rejected: { label: 'Rejected', variant: 'danger' },
  completed: { label: 'Completed', variant: 'info' },
  cancelled: { label: 'Cancelled', variant: 'info' },
};

function isoDay(offset = 0): string {
  const d = new Date();
  d.setDate(d.getDate() + offset);
  return d.toISOString().slice(0, 10);
}

function placementLabel(id: string, placements: SponsorPlacement[]): string {
  return (
    placements.find((p) => p.placement === id)?.label ??
    PLACEMENT_FALLBACK[id] ??
    id
  );
}

function dayKey(iso: string): string {
  return new Date(iso).toISOString().slice(5, 10);
}

// DailyBars — 14-day organic vs sponsored click mix (inline SVG, Lumina palette).
function DailyBars({ clicks }: { clicks: SponsorClick[] }) {
  const days = useMemo(() => {
    const out: { label: string; organic: number; sponsored: number }[] = [];
    for (let i = 13; i >= 0; i--) {
      const d = new Date();
      d.setDate(d.getDate() - i);
      out.push({ label: d.toISOString().slice(5, 10), organic: 0, sponsored: 0 });
    }
    const index = new Map(out.map((d, i) => [d.label, i]));
    clicks.forEach((c) => {
      const i = index.get(dayKey(c.created_at));
      if (i === undefined) return;
      if (c.sponsored) out[i].sponsored += 1;
      else out[i].organic += 1;
    });
    return out;
  }, [clicks]);

  const max = Math.max(1, ...days.map((d) => d.organic + d.sponsored));
  const w = 640;
  const h = 120;
  const pad = 24;
  const slot = (w - pad * 2) / days.length;
  const barW = Math.max(6, slot * 0.55);
  return (
    <svg viewBox={`0 0 ${w} ${h + 22}`} className="w-full" role="img" aria-label="Clicks over the last 14 days">
      {days.map((d, i) => {
        const x = pad + i * slot + (slot - barW) / 2;
        const organicH = (d.organic / max) * (h - pad);
        const sponsoredH = (d.sponsored / max) * (h - pad);
        return (
          <g key={d.label}>
            <rect x={x} y={h - organicH} width={barW} height={organicH} rx={3} className="fill-lumina-primary" />
            <rect x={x} y={h - organicH - sponsoredH} width={barW} height={sponsoredH} rx={3} style={{ fill: '#FF6600' }} />
            {i % 2 === 0 && (
              <text x={x + barW / 2} y={h + 15} textAnchor="middle" className="fill-lumina-muted-foreground text-[10px]">
                {d.label}
              </text>
            )}
          </g>
        );
      })}
      <line x1={pad} y1={h} x2={w - pad} y2={h} className="stroke-lumina-border" />
    </svg>
  );
}

function LedgerCard({ clicks }: { clicks: SponsorClick[] }) {
  return (
    <StudentCard>
      <StudentCardHeader>
        <p className="text-sm font-medium">Click ledger</p>
        <p className="mt-1 text-sm text-lumina-muted-foreground">
          The last 30 interactions. Student identity is never shown to colleges.
        </p>
      </StudentCardHeader>
      <StudentCardContent>
        {clicks.length === 0 ? (
          <EmptyState
            title="No clicks yet"
            description="Clicks on your listing will appear here — organic clicks are free."
            icon={<I.Eye size={28} />}
          />
        ) : (
          <div className="space-y-2">
            {clicks.map((c, i) => (
              <div key={`${c.created_at}-${i}`} className="flex items-center justify-between gap-3 rounded-2xl bg-lumina-secondary p-3">
                <div className="min-w-0">
                  <p className="truncate text-sm font-medium text-lumina-foreground">
                    {SOURCE_LABEL[c.source] || c.source}
                  </p>
                  <p className="text-[11px] text-lumina-muted-foreground">
                    {new Date(c.created_at).toLocaleString()}
                  </p>
                </div>
                <div className="flex shrink-0 items-center gap-2">
                  <StudentBadge variant={c.sponsored ? 'warning' : 'success'}>
                    {c.sponsored ? 'Sponsored' : 'Organic'}
                  </StudentBadge>
                  <span className="w-14 text-right text-xs font-bold tabular-nums text-lumina-foreground">
                    {c.credits_spent > 0 ? `−${c.credits_spent}` : '0'} cr
                  </span>
                </div>
              </div>
            ))}
          </div>
        )}
      </StudentCardContent>
    </StudentCard>
  );
}

// CampaignWizard — placement → audience → budget & dates → review/reserve.
// The placement list and every click price come from the server price card
// (AY 2027–28: sponsored search ₹25, course promotion ₹40, regional
// promotion ₹50, homepage featured ₹75, premium homepage banner ₹100).
function CampaignWizard({
  balance,
  placements,
  onDone,
}: {
  balance: number;
  placements: SponsorPlacement[];
  onDone: () => void;
}) {
  const create = useCreateSponsorCampaign();
  const { notify } = useToast();
  const [step, setStep] = useState(0);
  const [error, setError] = useState('');
  const buyable = useMemo(() => placements.filter((p) => !p.legacy), [placements]);
  const [form, setForm] = useState<CreateSponsorCampaignInput>({
    name: '',
    placement: buyable[0]?.placement ?? 'sponsored_search',
    target_state: '',
    target_course: '',
    budget_credits: 300,
    start_date: isoDay(0),
    end_date: isoDay(14),
  });
  const steps = ['Placement', 'Audience', 'Budget', 'Review'];

  const set = <K extends keyof CreateSponsorCampaignInput>(
    key: K,
    value: CreateSponsorCampaignInput[K],
  ) => {
    setError('');
    setForm((prev) => ({ ...prev, [key]: value }));
  };

  function next() {
    if (step === 0) {
      if (form.name.trim().length < 2) return setError('Campaign name needs at least 2 characters.');
      if (!form.placement) return setError('Pick a placement.');
    }
    if (step === 2) {
      if (form.budget_credits < 50) return setError('Minimum budget is 50 credits.');
      if (form.budget_credits > balance) return setError('Budget is above your available credits.');
      if (!form.start_date || !form.end_date) return setError('Pick start and end dates.');
      if (form.end_date < form.start_date) return setError('End date must be on or after the start date.');
    }
    setError('');
    setStep((s) => Math.min(steps.length - 1, s + 1));
  }

  function submit() {
    setError('');
    create.mutate(form, {
      onSuccess: (res) => {
        notify(res.message);
        onDone();
      },
      onError: (err) =>
        setError(err instanceof Error ? err.message : 'Could not create the campaign.'),
    });
  }

  return (
    <StudentCard>
      <StudentCardHeader>
        <div className="flex flex-wrap items-center justify-between gap-2">
          <p className="flex items-center gap-2 text-sm font-medium">
            <I.Rocket size={16} /> New campaign
          </p>
          <FlowGuide scene="college" compact />
        </div>
        <div className="mt-4 flex items-center gap-2">
          {steps.map((label, i) => (
            <div key={label} className="flex flex-1 items-center gap-2">
              <span
                className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-full text-[11px] font-bold ${
                  i <= step
                    ? 'bg-emerald-500 text-white'
                    : 'bg-lumina-secondary text-lumina-muted-foreground'
                }`}
              >
                {i + 1}
              </span>
              <span
                className={`hidden text-[11px] font-semibold sm:block ${
                  i === step ? 'text-lumina-foreground' : 'text-lumina-muted-foreground'
                }`}
              >
                {label}
              </span>
              {i < steps.length - 1 && <span className="h-px flex-1 bg-lumina-border" />}
            </div>
          ))}
        </div>
      </StudentCardHeader>
      <StudentCardContent className="space-y-4">
        {error && <StudentInlineError>{error}</StudentInlineError>}

        {step === 0 && (
          <>
            <Field label="Campaign name" required>
              <TInput
                value={form.name}
                onChange={(e) => set('name', e.target.value)}
                placeholder="e.g. December UG push"
                maxLength={120}
              />
            </Field>
            <div>
              <p className="mb-2 text-xs font-semibold text-lumina-muted-foreground">Placement</p>
              <div className="grid gap-2 sm:grid-cols-3">
                {buyable.map((p) => (
                  <button
                    key={p.placement}
                    type="button"
                    onClick={() => set('placement', p.placement)}
                    className={`rounded-2xl border p-3 text-left transition-colors ${
                      form.placement === p.placement
                        ? 'border-emerald-500 bg-emerald-50 dark:bg-emerald-950/30'
                        : 'border-lumina-border bg-lumina-secondary'
                    }`}
                  >
                    <span className="block text-sm font-semibold text-lumina-foreground">
                      {p.label}
                    </span>
                    <span className="mt-0.5 block text-[11px] text-lumina-muted-foreground">
                      {p.click_price} credits / click
                    </span>
                  </button>
                ))}
              </div>
            </div>
          </>
        )}

        {step === 1 && (
          <>
            <Field label="State or region" hint="Optional">
              <TInput
                value={form.target_state}
                onChange={(e) => set('target_state', e.target.value)}
                placeholder="e.g. Karnataka"
                maxLength={80}
              />
            </Field>
            <Field label="Course or discipline" hint="Optional">
              <TInput
                value={form.target_course}
                onChange={(e) => set('target_course', e.target.value)}
                placeholder="e.g. B.Tech CSE"
                maxLength={80}
              />
            </Field>
          </>
        )}

        {step === 2 && (
          <>
            <Field label="Budget (credits)" required hint={`Available: ${balance} credits · ${buyable.find((p) => p.placement === form.placement)?.click_price ?? '—'} credits / click`}>
              <TInput
                type="number"
                min={50}
                max={balance}
                value={form.budget_credits}
                onChange={(e) => set('budget_credits', Number(e.target.value))}
              />
            </Field>
            <div className="grid gap-3 sm:grid-cols-2">
              <Field label="Start date" required>
                <TInput
                  type="date"
                  value={form.start_date}
                  onChange={(e) => set('start_date', e.target.value)}
                />
              </Field>
              <Field label="End date" required>
                <TInput
                  type="date"
                  value={form.end_date}
                  onChange={(e) => set('end_date', e.target.value)}
                />
              </Field>
            </div>
          </>
        )}

        {step === 3 && (
          <>
            <div className="space-y-2 rounded-2xl bg-lumina-secondary p-3 text-sm">
              {[
                ['Campaign', form.name || '—'],
                ['Placement', placementLabel(form.placement, placements)],
                ['Audience', [form.target_state, form.target_course].filter(Boolean).join(' · ') || 'All India · All courses'],
                ['Budget', `${form.budget_credits} credits reserved`],
                ['Dates', `${form.start_date} → ${form.end_date}`],
              ].map(([label, value]) => (
                <div key={label} className="flex items-center justify-between gap-3">
                  <span className="text-lumina-muted-foreground">{label}</span>
                  <span className="text-right font-semibold text-lumina-foreground">{value}</span>
                </div>
              ))}
            </div>
            <p className="text-[11px] text-lumina-muted-foreground">
              Reserved now. Unused credits return if rejected or cancelled.
            </p>
          </>
        )}

        <div className="flex flex-wrap items-center justify-between gap-2">
          <Btn
            size="sm"
            variant="outline"
            disabled={create.isPending}
            onClick={() => (step === 0 ? onDone() : setStep((s) => s - 1))}
          >
            {step === 0 ? 'Cancel' : 'Back'}
          </Btn>
          {step < steps.length - 1 ? (
            <Btn size="sm" onClick={next}>Continue</Btn>
          ) : (
            <Btn size="sm" tone="action" disabled={create.isPending} onClick={submit}>
              {create.isPending ? 'Reserving…' : 'Reserve & submit'}
            </Btn>
          )}
        </div>
      </StudentCardContent>
    </StudentCard>
  );
}

function CampaignRow({
  c,
  placements,
  busy,
  onAction,
}: {
  c: SponsorCampaign;
  placements: SponsorPlacement[];
  busy: boolean;
  onAction: (action: 'pause' | 'resume' | 'cancel') => void;
}) {
  const meta = CAMPAIGN_STATUS[c.status] ?? { label: c.status, variant: 'info' as const };
  const pct = c.budget_credits > 0 ? Math.round((c.spent_credits / c.budget_credits) * 100) : 0;
  const tone =
    c.status === 'completed'
      ? 'positive'
      : c.status === 'active' || c.status === 'scheduled'
        ? 'active'
        : c.status === 'rejected' || c.status === 'cancelled'
          ? 'stalled'
          : 'warning';
  const open = ['pending_moderation', 'scheduled', 'active', 'paused'].includes(c.status);

  return (
    <div className="rounded-2xl border border-lumina-border bg-lumina-secondary p-4">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div className="min-w-0">
          <p className="truncate text-sm font-semibold text-lumina-foreground">{c.name}</p>
          <p className="mt-0.5 text-[11px] text-lumina-muted-foreground">
            {placementLabel(c.placement, placements)} · {c.start_date} → {c.end_date}
          </p>
        </div>
        <StudentBadge variant={meta.variant} appearance="solid">{meta.label}</StudentBadge>
      </div>

      <div className="mt-3 grid grid-cols-2 gap-2 text-xs sm:grid-cols-4">
        <span><b className="text-lumina-foreground">{c.remaining_credits}</b> <span className="text-lumina-muted-foreground">left</span></span>
        <span><b className="text-lumina-foreground">{c.clicks}</b> <span className="text-lumina-muted-foreground">clicks</span></span>
        <span><b className="text-lumina-foreground">{c.budget_credits}</b> <span className="text-lumina-muted-foreground">budget</span></span>
        <span><b className="text-lumina-foreground">{c.click_price}</b> <span className="text-lumina-muted-foreground">cr / click</span></span>
      </div>

      <div className="mt-3">
        <StudentProgress
          value={pct}
          tone={tone}
          label={`${pct}% of campaign budget used`}
          className="h-2"
        />
      </div>

      {c.moderation_note && (
        <p className="mt-2 text-[11px] text-lumina-muted-foreground">Note: {c.moderation_note}</p>
      )}

      {(open || c.status === 'paused') && (
        <div className="mt-3 flex flex-wrap gap-2">
          {(c.status === 'active' || c.status === 'scheduled') && (
            <Btn size="sm" variant="outline" disabled={busy} onClick={() => onAction('pause')}>Pause</Btn>
          )}
          {c.status === 'paused' && c.remaining_credits > 0 && (
            <Btn size="sm" variant="outline" disabled={busy} onClick={() => onAction('resume')}>Resume</Btn>
          )}
          {open && (
            <Btn size="sm" variant="outline" tone="danger" disabled={busy} onClick={() => onAction('cancel')}>Cancel</Btn>
          )}
        </div>
      )}
    </div>
  );
}

export function SponsorTab() {
  const { data, isLoading, error } = useSponsorSummary();
  const topup = useRazorpayTopUp({
    purpose: 'college_sponsor_topup',
    merchantName: 'AARVETHU College Console',
    invalidateKeys: [['college-sponsor'], ['college-portal'], ['college-billing']],
  });
  const topupBusy = topup.phase === 'creating' || topup.phase === 'checkout' || topup.phase === 'verifying';
  const billing = useBillingSummary();
  const campaigns = useSponsorCampaigns();
  const campaignAction = useSponsorCampaignAction();
  const { notify } = useToast();
  const router = useRouter();
  const [credits, setCredits] = useState('2000');
  const [invoicesOpen, setInvoicesOpen] = useState(false);
  const [activeInvoice, setActiveInvoice] = useState<BillingInvoice | null>(null);
  const [wizardOpen, setWizardOpen] = useState(false);
  const [busyCampaign, setBusyCampaign] = useState('');
  const [cancelTarget, setCancelTarget] = useState<SponsorCampaign | null>(null);

  if (isLoading) return <StudentSkeleton className="h-72 rounded-[32px]" />;
  if (error || !data) {
    return (
      <StudentCard className="p-6">
        <StudentInlineError>
          {error instanceof Error ? error.message : 'Unable to load your sponsorship console.'}
        </StudentInlineError>
      </StudentCard>
    );
  }

  const summary: SponsorSummary = data;
  const campaignList = campaigns.data?.campaigns ?? [];
  const placements = summary.placements ?? [];
  const minTopUp = summary.min_credit_purchase ?? FALLBACK_MIN_TOPUP;
  const maxTopUp = summary.max_credit_purchase ?? FALLBACK_MAX_TOPUP;

  return (
    <div className="space-y-5">
      <FlowGuide scene="college" />

      {/* Status */}
      <StudentCard>
        <StudentCardHeader>
          <div className="flex flex-wrap items-center justify-between gap-2">
            <p className="flex items-center gap-2 text-2xl font-semibold text-lumina-foreground">
              <I.Rocket size={20} /> Sponsored listing
            </p>
            <StudentBadge variant={summary.sponsored ? 'success' : 'info'} appearance="solid">
              {summary.sponsored ? 'Active' : 'Paused'}
            </StudentBadge>
          </div>
          <div className="mt-3 flex flex-wrap gap-2">
            <Btn size="sm" variant="outline" onClick={() => setInvoicesOpen(true)}>View invoices</Btn>
            <Btn size="sm" variant="outline" onClick={() => router.push('/college/dashboard?tab=billing')}>Billing</Btn>
          </div>
          <p className="mt-2 text-sm text-lumina-muted-foreground">
            Sponsored listings are labeled <b className="text-lumina-foreground">Sponsored</b> and may appear
            first in Search and Recommended. Impressions are free; each valid click costs your
            placement&apos;s price (₹25–₹100), and organic clicks are free and unlimited.
            Sponsorship never affects the AARVETHU Score.
          </p>
        </StudentCardHeader>
      </StudentCard>

      {/* Balances */}
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <PrimaryStatTile
          icon={<I.Wallet size={18} />}
          value={summary.balance}
          label="AARVETHU Credits"
          hint="Shared wallet"
        />
        <PrimaryStatTile
          icon={<I.Rocket size={18} />}
          value={summary.credits_remaining}
          label="Sponsorship credits remaining"
          hint={`${summary.credits_spent_total} credits spent all time`}
        />
        <PrimaryStatTile
          icon={<I.Users size={18} />}
          value={summary.organic_clicks_30d}
          label="Organic leads (30d)"
          hint="Free, unlimited"
        />
        <PrimaryStatTile
          icon={<I.TrendingUp size={18} />}
          value={summary.sponsored_clicks_30d}
          label="Sponsored clicks (30d)"
          hint="Billed 1 credit each"
        />
      </div>

      {/* Campaigns */}
      {wizardOpen && (
        <CampaignWizard
          balance={summary.balance}
          placements={placements}
          onDone={() => setWizardOpen(false)}
        />
      )}

      <StudentCard>
        <StudentCardHeader>
          <div className="flex flex-wrap items-center justify-between gap-2">
            <p className="flex items-center gap-2 text-sm font-medium">
              <I.TrendingUp size={16} /> Campaigns
            </p>
            <Btn size="sm" tone="action" onClick={() => setWizardOpen((v) => !v)}>
              <I.Plus size={14} /> New campaign
            </Btn>
          </div>
        </StudentCardHeader>
        <StudentCardContent className="space-y-3">
          {campaignAction.error && (
            <StudentInlineError>
              {campaignAction.error instanceof Error ? campaignAction.error.message : 'Campaign action failed.'}
            </StudentInlineError>
          )}
          {campaigns.isLoading ? (
            <StudentSkeleton className="h-24 rounded-2xl" />
          ) : campaignList.length === 0 ? (
            <EmptyState
              title="No campaigns yet"
              description="Reserve a budget for a labelled placement."
              icon={<I.Rocket size={28} />}
            />
          ) : (
            campaignList.map((c) => (
              <CampaignRow
                key={c.id}
                c={c}
                placements={placements}
                busy={busyCampaign === c.id}
                onAction={(act) => {
                  if (act === 'cancel') {
                    setCancelTarget(c);
                    return;
                  }
                  setBusyCampaign(c.id);
                  campaignAction.mutate(
                    { id: c.id, action: act },
                    {
                      onSuccess: () => notify(act === 'pause' ? 'Campaign paused.' : 'Campaign resumed.'),
                      onSettled: () => setBusyCampaign(''),
                    },
                  );
                }}
              />
            ))
          )}
        </StudentCardContent>
      </StudentCard>

      {/* Add credits */}
      <StudentCard>
        <StudentCardHeader>
          <p className="text-sm font-medium">Add sponsorship credits</p>
          <p className="mt-1 text-sm text-lumina-muted-foreground">
            Top-up credits through the payment gateway.
          </p>
        </StudentCardHeader>
        <StudentCardContent>
          {topup.error && (
            <StudentInlineError className="mb-4">
              {topup.error}
            </StudentInlineError>
          )}
          {topup.phase === 'paid' && (
            <p className="mb-4 rounded-2xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm font-semibold text-emerald-800">
              Payment confirmed. {topup.view?.credited_credits ?? 0} sponsorship credits added.
            </p>
          )}
          <div className="flex flex-wrap items-end gap-3">
            <Field label="Credits" hint={`Minimum credit purchase: ${minTopUp} credits (₹${minTopUp})`}>
              <TInput
                type="number"
                min={minTopUp}
                max={maxTopUp}
                value={credits}
                onChange={(e) => setCredits(e.target.value)}
              />
            </Field>
            <Btn
              tone="action"
              className="min-h-[40px]"
              disabled={topupBusy || Number(credits) < minTopUp || Number(credits) > maxTopUp}
              onClick={() => topup.start(Number(credits))}
            >
              {topupBusy ? 'Processing…' : 'Top Up Credits'}
            </Btn>
            {topup.phase === 'failed' && (
              <Btn className="min-h-[40px]" disabled={topupBusy} onClick={() => topup.start(Number(credits))}>
                Retry payment
              </Btn>
            )}
          </div>
        </StudentCardContent>
      </StudentCard>
      <MockCheckoutDialog
        order={topup.phase === 'checkout' ? topup.pendingOrder : null}
        busy={topup.phase === 'verifying'}
        onResult={(outcome) => topup.simulate(outcome)}
      />

      {/* 14-day mix */}
      <StudentCard>
        <StudentCardHeader>
          <p className="text-sm font-medium">Clicks — last 14 days</p>
          <p className="mt-1 flex items-center gap-3 text-[11px] text-lumina-muted-foreground">
            <span className="inline-flex items-center gap-1"><span className="h-2 w-2 rounded-full bg-lumina-primary" /> Organic</span>
            <span className="inline-flex items-center gap-1"><span className="h-2 w-2 rounded-full" style={{ background: '#FF6600' }} /> Sponsored</span>
          </p>
        </StudentCardHeader>
        <StudentCardContent>
          <DailyBars clicks={summary.clicks} />
        </StudentCardContent>
      </StudentCard>

      <LedgerCard clicks={summary.clicks} />

      <Modal
        open={cancelTarget !== null}
        onClose={() => setCancelTarget(null)}
        title="Cancel campaign?"
        wide
      >
        <p className="text-sm text-lumina-muted-foreground">
          Unused reserved credits return to your wallet.
        </p>
        <div className="mt-4 flex flex-wrap justify-end gap-2">
          <Btn size="sm" variant="outline" onClick={() => setCancelTarget(null)}>Keep campaign</Btn>
          <Btn
            size="sm"
            tone="danger"
            disabled={campaignAction.isPending}
            onClick={() => {
              if (!cancelTarget) return;
              const id = cancelTarget.id;
              setCancelTarget(null);
              setBusyCampaign(id);
              campaignAction.mutate(
                { id, action: 'cancel' },
                {
                  onSuccess: (res) => notify(`Campaign cancelled. ${res.released} credits returned.`),
                  onSettled: () => setBusyCampaign(''),
                },
              );
            }}
          >
            Cancel & release credits
          </Btn>
        </div>
      </Modal>

      <Modal open={invoicesOpen} onClose={() => setInvoicesOpen(false)} wide title="Credits invoices">
        {(billing.data?.invoices || []).length === 0 ? (
          <EmptyState title="No invoices yet" description="Credits purchases appear here." icon={<I.File size={28} />} />
        ) : (
          <div className="space-y-2">
            {(billing.data?.invoices || []).map((invoice) => (
              <div key={invoice.id} className="flex flex-wrap items-center justify-between gap-3 rounded-2xl bg-lumina-secondary p-3">
                <div className="min-w-0">
                  <p className="truncate text-sm font-medium text-lumina-foreground">{invoice.invoice_number}</p>
                  <p className="text-[11px] text-lumina-muted-foreground">
                    {new Date(invoice.created_at).toLocaleDateString()} · {invoice.credits} credits · ₹{invoice.total_amount}
                  </p>
                </div>
                <Btn size="sm" variant="outline" onClick={() => setActiveInvoice(invoice)}>View</Btn>
              </div>
            ))}
          </div>
        )}
      </Modal>

      <InvoiceDialog
        invoice={activeInvoice}
        collegeName={billing.data?.college_name}
        open={activeInvoice !== null}
        onClose={() => setActiveInvoice(null)}
      />
    </div>
  );
}
