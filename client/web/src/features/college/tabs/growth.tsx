// features/college/tabs/growth.tsx — College Growth Portal, horizontal tier
// matrix (user-directed deviation 2026-09-27).
//
// Four tiers (Basic / Standard / Advanced / Premium) gated on CONFIRMED
// ADMISSIONS made. Reaching a threshold auto-completes the milestone and credits
// the shared AARVETHU Credits wallet once; "Pay for next level" charges the
// internal mock gateway and skips straight to the next tier. Confirmed
// admissions is the gate row; the other rows keep independent per-column checks.
// Growth tiers never affect the AARVETHU Score.
'use client';
import { Fragment } from 'react';
import { useRouter } from 'next/navigation';
import { Btn } from '@/components/ui';
import { I } from '@/components/ui/icons';
import {
  StudentCard,
  StudentCardHeader,
  StudentCardContent,
} from '@/components/ui/student-card';
import { StudentBadge } from '@/components/ui/student-feedback';
import { PrimaryStatTile } from '@/components/ui/student-stats';
import { AnimatedNumber } from '@/components/ui/animated-number';
import { EmptyState } from '@/components/ui';
import { useUnlockGrowthLevel, useCollegePortal } from '@/features/college/hooks';
import type { GrowthSummary } from '@/features/college/hooks';
import { useToast } from '@/lib/toast-context';

// Tier header palette. Colors resolve to the --growth-tier-* tokens
// (globals.css / tailwind.config.ts) — never a raw hex in page code (§3.8).
const TIER_HEADER: Record<string, string> = {
  basic: 'bg-growthTier-basic text-lumina-foreground',
  standard: 'bg-growthTier-standard text-white',
  advanced: 'bg-growthTier-advanced text-white',
  premium: 'bg-growthTier-premium text-white',
};

function tierHeaderClass(index: number, total: number, key: string): string {
  const ends = [
    index === 0 ? 'rounded-tl-xl' : '',
    index === total - 1 ? 'rounded-tr-xl' : '',
  ].join(' ');
  return `${TIER_HEADER[key] || 'bg-lumina-secondary text-lumina-foreground'} ${ends}`;
}

export function GrowthTab({ growth }: { growth?: GrowthSummary }) {
  const router = useRouter();
  const { notify } = useToast();
  const unlock = useUnlockGrowthLevel();
  const portal = useCollegePortal();

  // Self-contained guard: a caller may hand us raw server data whose shape
  // predates the tier matrix (pre-337fc78 sent levels[], not tiers[]). Never
  // dereference growth.tiers directly — degrade to a truthful version-skew
  // EmptyState with a Retry that refetches the shared portal query.
  const tiers = growth?.tiers ?? [];
  const metrics = growth?.metrics ?? [];

  if (!growth || tiers.length === 0) {
    return (
      <EmptyState
        title="Growth tiers unavailable"
        description="The portal API is running an older release than this page. Retry after the latest API deploy is live."
        icon={<I.Award size={28} />}
        action={
          <Btn tone="trust" variant="outline" onClick={() => portal.refetch()} disabled={portal.isFetching}>
            {portal.isFetching ? 'Retrying…' : 'Retry'}
          </Btn>
        }
      />
    );
  }

  const currentCol = tiers.findIndex((t) => t.level === growth.current_tier);
  const current = tiers.find((t) => t.level === growth.current_tier) || tiers[0];

  return (
    <div className="space-y-5">
      <div>
        <p className="text-sm font-bold uppercase tracking-wide text-lumina-muted-foreground">Visibility milestones</p>
        <h2 className="type-h2 mt-1 text-lumina-foreground">Growth Levels</h2>
        <p className="mt-1 text-sm text-lumina-muted-foreground">
          Tiers unlock as you make confirmed admissions. Every milestone credits your shared
          AARVETHU Credits wallet, spendable on sponsored leads.
        </p>
      </div>

      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <PrimaryStatTile icon={<I.Award size={18} />} value={current.name} label="Current level" hint={`Level ${current.level}`} />
        <PrimaryStatTile icon={<I.Users size={18} />} value={<AnimatedNumber value={growth.admissions_total} />} label="Admissions made" hint="Confirmed admissions" />
        <PrimaryStatTile icon={<I.Wallet size={18} />} value={<AnimatedNumber value={growth.credits_earned} />} label="Milestone credits earned" hint="Spend on sponsored leads" />
        <PrimaryStatTile icon={<I.TrendingUp size={18} />} value={<AnimatedNumber value={growth.leads_total} />} label="Total leads" hint="Views + applications + questions" />
      </div>

      <StudentCard>
        <StudentCardContent className="flex flex-col gap-3 p-6 sm:flex-row sm:items-center sm:justify-between">
          <p className="flex items-start gap-2 text-sm text-lumina-muted-foreground">
            <span className="mt-0.5 text-lumina-primary"><I.Info size={16} /></span>
            Milestone credits land in your shared AARVETHU Credits wallet and are spent on
            sponsored leads (1 credit / click).
          </p>
          <Btn size="sm" variant="outline" onClick={() => router.push('/college/dashboard?tab=sponsor')}>
            Sponsor console
          </Btn>
        </StudentCardContent>
      </StudentCard>

      {growth.next && (
        <StudentCard className="border border-lumina-border">
          <StudentCardHeader>
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <p className="text-sm font-bold uppercase tracking-wide">Unlock the next level</p>
                <p className="mt-1 text-lg font-semibold text-lumina-foreground">
                  {growth.next.name} — ₹{growth.next.price_inr.toLocaleString('en-IN')}
                </p>
              </div>
              <Btn
                disabled={unlock.isPending}
                onClick={() =>
                  unlock.mutate(undefined, {
                    onSuccess: (res) => notify(res.message || `${res.name} tier unlocked.`),
                  })
                }
              >
                {unlock.isPending ? 'Processing…' : 'Pay for next level'}
              </Btn>
            </div>
            <p className="mt-2 text-sm text-lumina-muted-foreground">
              {growth.next.admissions_needed > 0
                ? `${growth.next.admissions_needed.toLocaleString('en-IN')} more confirmed admissions to earn it, or skip ahead now.`
                : 'Your admissions already qualify — reload to claim it, or skip ahead now.'}{' '}
              Charged via the internal mock gateway; no money is collected.
            </p>
            {(growth.next.benefits ?? []).length > 0 && (
              <div className="mt-3 flex flex-wrap items-center gap-1.5">
                <span className="text-xs font-semibold text-lumina-muted-foreground">Includes:</span>
                {(growth.next.benefits ?? []).map((b, bi) => (
                  <span
                    key={`${b}-${bi}`}
                    className="inline-flex items-center gap-1 rounded-full bg-lumina-muted px-2.5 py-1 text-[11px] text-lumina-foreground"
                  >
                    <I.CheckCircle size={12} />
                    {b}
                  </span>
                ))}
              </div>
            )}
          </StudentCardHeader>
        </StudentCard>
      )}

      <StudentCard>
        <StudentCardHeader>
          <p className="text-sm font-bold uppercase tracking-wide">Level benefits</p>
          <h3 className="type-h3 mt-1 text-lumina-foreground">What each level unlocks</h3>
        </StudentCardHeader>
        <StudentCardContent>
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
            {tiers.map((t) => {
              const benefits = t.benefits ?? [];
              const isCurrent = t.level === current.level;
              return (
                <div key={t.key} className="flex flex-col overflow-hidden rounded-2xl border border-lumina-border">
                  <div className={`px-4 py-3 ${TIER_HEADER[t.key] || 'bg-lumina-secondary text-lumina-foreground'}`}>
                    <p className="text-sm font-bold">{t.name}</p>
                    <p className="mt-0.5 text-[10px] opacity-80">{t.range} admissions</p>
                  </div>
                  <div className="flex flex-1 flex-col gap-3 p-4">
                    <div className="flex flex-wrap items-center gap-2">
                      {t.unlocked ? (
                        t.source === 'paid' ? (
                          <StudentBadge variant="warning">Paid</StudentBadge>
                        ) : isCurrent ? (
                          <StudentBadge variant="success">Current</StudentBadge>
                        ) : (
                          <StudentBadge variant="success">Unlocked</StudentBadge>
                        )
                      ) : (
                        <span className="text-[11px] font-medium text-lumina-muted-foreground">Locked</span>
                      )}
                    </div>
                    {benefits.length === 0 ? (
                      <p className="text-xs text-lumina-muted-foreground">No benefits configured yet.</p>
                    ) : (
                      <ul className="flex flex-wrap gap-1.5">
                        {benefits.map((b, bi) => (
                          <li
                            key={`${b}-${bi}`}
                            className={`inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-[11px] ${
                              t.unlocked
                                ? 'bg-lumina-success/15 text-lumina-success'
                                : 'bg-lumina-muted text-lumina-muted-foreground'
                            }`}
                          >
                            <I.CheckCircle size={12} />
                            {b}
                          </li>
                        ))}
                      </ul>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        </StudentCardContent>
      </StudentCard>

      <StudentCard>
        <StudentCardHeader>
          <p className="text-sm font-bold uppercase tracking-wide">Tier matrix</p>
          <h3 className="type-h3 mt-1 text-lumina-foreground">Where you stand</h3>
          <p className="mt-1 text-sm text-lumina-muted-foreground">
            Each row is measured against its own bands — a row may clear a different tier than
            the admissions gate.
          </p>
        </StudentCardHeader>
        <StudentCardContent>
          <div className="aur-scroll-x">
            <div
              className="grid min-w-[880px]"
              style={{ gridTemplateColumns: `240px 120px repeat(${tiers.length}, minmax(130px, 1fr))` }}
            >
              {/* Header row */}
              <div className="px-4 py-3 text-xs font-bold uppercase tracking-wide text-lumina-muted-foreground">
                Metric Name
              </div>
              <div className="px-4 py-3 text-right text-xs font-bold uppercase tracking-wide text-lumina-muted-foreground">
                Your Performance
              </div>
              {tiers.map((t, i) => (
                <div key={t.key} className={`px-3 py-3 text-center ${tierHeaderClass(i, tiers.length, t.key)}`}>
                  <p className="text-sm font-bold">{t.name}</p>
                  <p className="mt-0.5 text-[10px] opacity-80">{t.range} admissions</p>
                  <p className="mt-1 inline-flex items-center gap-1 rounded-full bg-white/25 px-2 py-0.5 text-[10px] font-semibold">
                    +{t.credits} cr
                  </p>
                  {t.source === 'paid' && (
                    <span className="mt-1 block">
                      <StudentBadge variant="warning" appearance="solid">Paid</StudentBadge>
                    </span>
                  )}
                  {i === currentCol && (
                    <p className="mt-1 text-[10px] font-semibold">Your trending level</p>
                  )}
                </div>
              ))}

              {/* Metric rows */}
              {metrics.map((m) => (
                <Fragment key={m.key}>
                  <div className="sticky left-0 z-10 flex items-center gap-1.5 border-b border-lumina-border bg-lumina-card px-4 py-3">
                    <span className={`text-sm text-lumina-foreground ${m.gate ? 'font-bold' : 'font-medium'}`}>
                      {m.label}
                    </span>
                    <span title={m.hint} className="cursor-help text-lumina-muted-foreground">
                      <I.Info size={13} />
                    </span>
                  </div>
                  <div className="flex items-end justify-end border-b border-lumina-border px-4 py-3 text-right">
                    <span className="text-sm font-bold tabular-nums text-lumina-foreground">{m.display}</span>
                  </div>
                  {m.cells.map((cell, ci) => (
                    <div
                      key={ci}
                      className={`flex flex-col items-center justify-center border-b border-lumina-border px-3 py-3 text-center ${
                        ci === currentCol ? 'bg-growthTier-active' : ''
                      }`}
                    >
                      {cell.achieved ? (
                        <span className="inline-flex items-center gap-1.5">
                          <span className="flex h-6 w-6 items-center justify-center rounded-full bg-lumina-success/15 text-lumina-success">
                            <I.CheckCircle size={15} />
                          </span>
                          <span className="text-[11px] font-medium text-lumina-foreground">{cell.range}</span>
                        </span>
                      ) : (
                        <span className="text-[11px] text-lumina-muted-foreground">{cell.range}</span>
                      )}
                      {m.gate && cell.hint && (
                        <span className="mt-1 text-[10px] text-lumina-muted-foreground">{cell.hint}</span>
                      )}
                      {m.gate && cell.achieved && tiers[ci]?.source === 'paid' && (
                        <span className="mt-1">
                          <StudentBadge variant="warning">Paid</StudentBadge>
                        </span>
                      )}
                    </div>
                  ))}
                </Fragment>
              ))}
            </div>
          </div>
        </StudentCardContent>
      </StudentCard>
    </div>
  );
}
