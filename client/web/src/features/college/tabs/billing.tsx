// features/college/tabs/billing.tsx — the college Billing & Credits console
// (user-directed 2026-09-26). Deep-linkable at /college/dashboard?tab=billing.
//
// One GET /college/billing payload drives the whole page: the shared wallet
// balance, its ledger, credits-purchase invoices, application-fee earnings and
// weekly payouts. Every figure is a real DB aggregate; the sandbox nature is
// stated plainly. Outer cards use StudentCard (32px), inner tiles rounded-2xl.
'use client';
import { useMemo, useState } from 'react';
import { useToast } from '@/lib/toast-context';
import { Btn, EmptyState, TSelect } from '@/components/ui';
import { I } from '@/components/ui/icons';
import {
  StudentCard,
  StudentCardHeader,
  StudentCardContent,
} from '@/components/ui/student-card';
import { StudentBadge, StudentInlineError, StudentSkeleton } from '@/components/ui/student-feedback';
import { PrimaryStatTile } from '@/components/ui/student-stats';
import { AnimatedNumber } from '@/components/ui/animated-number';
import { useBillingSummary, useBillingMonthly, type BillingInvoice, type BillingLedgerEntry } from '@/features/college/hooks';
import { useRazorpayTopUp } from '@/lib/payments/razorpay';
import { MockCheckoutDialog } from '@/components/payments/mock-checkout-dialog';
import { fmtDateShort } from '@/lib/admissions-constants';
import { InvoiceDialog } from './invoice-dialog';

type Period = 'month' | 'quarter' | 'fy' | 'all';
type LedgerFilter = 'all' | 'purchase' | 'sponsor_click' | 'contact_unlock';

const LEDGER_LABEL: Record<string, string> = {
  sponsor_topup: 'Credits purchase',
  sponsor_click: 'Sponsored click',
  sponsor_reserve: 'Campaign budget reserved',
  sponsor_release: 'Campaign budget released',
  contact_unlock: 'Contact reveal',
  signup_bonus: 'Opening credits',
  guidance_escrow: 'Guidance escrow',
  guidance_payout: 'Guidance payout',
  topup: 'Top-up',
  refund: 'Refund',
  adjustment: 'Adjustment',
  lead_purchase: 'Lead purchase',
};

function inr(value: number): string {
  return `₹${Number(value).toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
}

function periodStart(period: Period): number | null {
  const now = new Date();
  if (period === 'all') return null;
  if (period === 'month') return new Date(now.getFullYear(), now.getMonth(), 1).getTime();
  if (period === 'quarter') {
    const d = new Date(now);
    d.setMonth(d.getMonth() - 3);
    return d.getTime();
  }
  // Indian financial year starts 1 April.
  const year = now.getMonth() >= 3 ? now.getFullYear() : now.getFullYear() - 1;
  return new Date(year, 3, 1).getTime();
}

function within(iso: string, start: number | null): boolean {
  if (start === null) return true;
  const t = new Date(iso).getTime();
  return Number.isNaN(t) ? true : t >= start;
}

export function BillingTab() {
  const { notify } = useToast();
  const { data, isLoading, error, refetch } = useBillingSummary();
  const topup = useRazorpayTopUp({
    purpose: 'college_sponsor_topup',
    merchantName: 'AARVETHU College Console',
    invalidateKeys: [['college-sponsor'], ['college-portal'], ['college-billing']],
  });
  const topupBusy = topup.phase === 'creating' || topup.phase === 'checkout' || topup.phase === 'verifying';
  const [period, setPeriod] = useState<Period>('all');
  const [ledgerFilter, setLedgerFilter] = useState<LedgerFilter>('all');
  const [invoiceOpen, setInvoiceOpen] = useState<BillingInvoice | null>(null);
  const [exporting, setExporting] = useState(false);

  const start = useMemo(() => periodStart(period), [period]);
  const ledger = useMemo(() => (data?.ledger || []).filter((e) => within(e.created_at, start)), [data, start]);
  const invoices = useMemo(() => (data?.invoices || []).filter((i) => within(i.created_at, start)), [data, start]);
  const earningsRows = useMemo(() => (data?.earnings_rows || []).filter((e) => within(e.created_at, start)), [data, start]);

  const spentByKind = data?.spent_by_kind || {};
  const creditsSpentPeriod = useMemo(
    () => ledger.filter((e) => e.credits < 0).reduce((sum, e) => sum + -e.credits, 0),
    [ledger],
  );
  const creditsPurchasedPeriod = useMemo(
    () => ledger.filter((e) => e.kind === 'sponsor_topup').reduce((sum, e) => sum + e.credits, 0),
    [ledger],
  );

  const filteredLedger = useMemo(() => {
    if (ledgerFilter === 'all') return ledger;
    if (ledgerFilter === 'purchase') return ledger.filter((e) => e.kind === 'sponsor_topup');
    return ledger.filter((e) => e.kind === ledgerFilter);
  }, [ledger, ledgerFilter]);

  const ledgerCounts = useMemo(
    () => ({
      all: ledger.length,
      purchase: ledger.filter((e) => e.kind === 'sponsor_topup').length,
      sponsor_click: ledger.filter((e) => e.kind === 'sponsor_click').length,
      contact_unlock: ledger.filter((e) => e.kind === 'contact_unlock').length,
    }),
    [ledger],
  );

  async function exportStatement() {
    setExporting(true);
    try {
      const XLSX = await import('xlsx');
      const book = XLSX.utils.book_new();
      XLSX.utils.book_append_sheet(book, XLSX.utils.json_to_sheet(filteredLedger.map((e) => ({
        Date: fmtDateShort(e.created_at),
        Type: LEDGER_LABEL[e.kind] || e.kind,
        Description: e.description,
        Reference: e.reference || '',
        Credits: e.credits,
        'Balance after': e.balance_after,
        Invoice: e.invoice_number || '',
      }))), 'Credits ledger');
      XLSX.utils.book_append_sheet(book, XLSX.utils.json_to_sheet(invoices.map((i) => ({
        Invoice: i.invoice_number,
        Issued: fmtDateShort(i.created_at),
        Credits: i.credits,
        Amount: i.total_amount,
        Status: i.status,
        'Txn ID': i.txn_id,
      }))), 'Invoices');
      XLSX.writeFile(book, `billing-statement-${new Date().toISOString().slice(0, 10)}.xlsx`);
      notify('Billing statement exported.');
    } catch {
      notify('Export failed. Please try again.');
    } finally {
      setExporting(false);
    }
  }

  if (isLoading) {
    return (
      <div className="space-y-5">
        <div className="grid grid-cols-2 gap-3 xl:grid-cols-4">
          {[0, 1, 2, 3].map((item) => <StudentSkeleton key={item} className="h-24 rounded-2xl" />)}
        </div>
        <StudentSkeleton className="h-64 rounded-[32px]" />
        <StudentSkeleton className="h-64 rounded-[32px]" />
      </div>
    );
  }

  if (error || !data) {
    return (
      <StudentCard className="p-6">
        <StudentInlineError>
          {error instanceof Error ? error.message : 'Unable to load billing.'}
        </StudentInlineError>
        <div className="mt-4">
          <Btn size="sm" onClick={() => refetch()}>Retry</Btn>
        </div>
      </StudentCard>
    );
  }

  // Defense-in-depth behind the hook's shaped read (hooks.ts): a stale API can
  // omit these collections, so never dereference them directly.
  const payouts = data.payouts ?? [];
  const earnings = data.earnings ?? {
    holdings: 0,
    collected_total: 0,
    platform_fee_total: 0,
    next_payout_amount: 0,
    next_payout_date: '—',
  };

  return (
    <div className="space-y-5">
      {/* Header */}
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <p className="text-sm font-medium text-lumina-muted-foreground">Billing &amp; Credits</p>
          <h2 className="type-h2 mt-1 text-lumina-foreground">Billing</h2>
          <p className="mt-1 text-sm text-lumina-muted-foreground">
            {data.college_name || 'Your college'} · credits · invoices · earnings · payouts
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <TSelect
            value={period}
            onChange={(event) => setPeriod(event.target.value as Period)}
            className="sm:w-auto"
            aria-label="Billing period"
          >
            <option value="month">This month</option>
            <option value="quarter">Last 3 months</option>
            <option value="fy">This financial year</option>
            <option value="all">All time</option>
          </TSelect>
          <Btn size="sm" variant="outline" disabled={exporting} onClick={exportStatement}>
            <I.Download size={15} /> {exporting ? 'Exporting...' : 'Download statement'}
          </Btn>
        </div>
      </div>

      {/* KPI row */}
      <div className="grid grid-cols-2 gap-3 xl:grid-cols-4">
        <PrimaryStatTile icon={<I.Wallet size={18} />} value={<AnimatedNumber value={data.balance} />} label="Credits balance" hint="Shared wallet" />
        <PrimaryStatTile
          icon={<I.TrendingUp size={18} />}
          value={<AnimatedNumber value={creditsSpentPeriod} />}
          label="Credits spent"
          hint={`${spentByKind.sponsor_click || 0} sponsored clicks · ${spentByKind.contact_unlock || 0} contact reveals`}
        />
        <PrimaryStatTile
          icon={<I.File size={18} />}
          value={<AnimatedNumber value={creditsPurchasedPeriod} />}
          label="Credits purchased"
          hint={invoices.length > 0 ? `${invoices.length} invoice${invoices.length === 1 ? '' : 's'}` : 'No purchases yet'}
        />
        <PrimaryStatTile
          icon={<I.Award size={18} />}
          value={<AnimatedNumber value={Number(earnings.holdings)} prefix="₹" />}
          label="Holdings"
          hint={`Next payout ${earnings.next_payout_date} · ₹${Number(earnings.eligible_amount ?? earnings.holdings).toLocaleString('en-IN')} ready, ₹${Number(earnings.locked_amount ?? 0).toLocaleString('en-IN')} in settlement`}
        />
      </div>

      {/* Top up */}
      <TopUpCard
        balance={data.balance}
        pending={topupBusy}
        onTopUp={(credits) => topup.start(credits)}
        topupError={topup.error}
        paidMessage={topup.phase === 'paid' ? `Payment confirmed. ${topup.view?.credited_credits ?? 0} sponsorship credits added.` : null}
      />
      <MockCheckoutDialog
        order={topup.phase === 'checkout' ? topup.pendingOrder : null}
        busy={topup.phase === 'verifying'}
        onResult={(outcome) => topup.simulate(outcome)}
      />

      {/* Monthly consolidated statement (AY 2027–28) */}
      <MonthlyReportCard collegeName={data.college_name} />

      {/* Credits ledger */}
      <StudentCard>
        <StudentCardHeader>
          <div className="flex flex-wrap items-center justify-between gap-2">
            <p className="text-sm font-medium">Credits ledger</p>
            <p className="text-xs text-lumina-muted-foreground">Showing {filteredLedger.length} of {ledger.length}</p>
          </div>
          <div className="mt-3 flex flex-wrap gap-2">
            {([
              ['all', 'All', ledgerCounts.all],
              ['purchase', 'Purchases', ledgerCounts.purchase],
              ['sponsor_click', 'Sponsored clicks', ledgerCounts.sponsor_click],
              ['contact_unlock', 'Contact reveals', ledgerCounts.contact_unlock],
            ] as const).map(([id, label, count]) => {
              const active = ledgerFilter === id;
              return (
                <button
                  key={id}
                  type="button"
                  onClick={() => setLedgerFilter(id)}
                  className={`rounded-full px-3 py-1.5 text-xs font-semibold transition-colors ${
                    active ? 'bg-lumina-primary text-white' : 'bg-lumina-secondary text-lumina-muted-foreground hover:text-lumina-foreground'
                  }`}
                >
                  {label} · {count}
                </button>
              );
            })}
          </div>
        </StudentCardHeader>
        <StudentCardContent>
          {filteredLedger.length === 0 ? (
            <EmptyState title="No credits activity yet" description="Top up credits or unlock a student contact to see ledger rows here." icon={<I.Wallet size={28} />} />
          ) : (
            <div className="aur-scroll-x aur-scroll-fade overflow-x-auto">
              <table className="w-full min-w-[720px] text-sm">
                <thead>
                  <tr className="border-b border-lumina-border text-left text-[11px] font-medium text-lumina-muted-foreground">
                    <th className="py-2 pr-3 font-semibold">Date</th>
                    <th className="py-2 pr-3 font-semibold">Type</th>
                    <th className="py-2 pr-3 font-semibold">Description</th>
                    <th className="py-2 pr-3 font-semibold">Reference</th>
                    <th className="py-2 pr-3 text-right font-semibold">Credits</th>
                    <th className="py-2 pr-3 text-right font-semibold">Balance after</th>
                    <th className="py-2 font-semibold">Invoice</th>
                  </tr>
                </thead>
                <tbody>
                  {filteredLedger.map((entry, index) => (
                    <LedgerRow key={`${entry.created_at}-${index}`} entry={entry} />
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </StudentCardContent>
      </StudentCard>

      {/* Invoices */}
      <StudentCard>
        <StudentCardHeader>
          <p className="text-sm font-medium">Invoices</p>
          <p className="mt-1 text-sm text-lumina-muted-foreground">One invoice per credits purchase, written with the top-up.</p>
        </StudentCardHeader>
        <StudentCardContent>
          {invoices.length === 0 ? (
            <EmptyState title="No invoices yet" description="Credits purchases appear here." icon={<I.File size={28} />} />
          ) : (
            <div className="aur-scroll-x aur-scroll-fade overflow-x-auto">
              <table className="w-full min-w-[720px] text-sm">
                <thead>
                  <tr className="border-b border-lumina-border text-left text-[11px] font-medium text-lumina-muted-foreground">
                    <th className="py-2 pr-3 font-semibold">Invoice</th>
                    <th className="py-2 pr-3 font-semibold">Issued</th>
                    <th className="py-2 pr-3 text-right font-semibold">Credits</th>
                    <th className="py-2 pr-3 text-right font-semibold">Amount</th>
                    <th className="py-2 pr-3 font-semibold">Status</th>
                    <th className="py-2 pr-3 font-semibold">Txn ID</th>
                    <th className="py-2 font-semibold" />
                  </tr>
                </thead>
                <tbody>
                  {invoices.map((invoice) => (
                    <tr key={invoice.id} className="border-b border-lumina-border/60">
                      <td className="py-2.5 pr-3 font-medium text-lumina-foreground">{invoice.invoice_number}</td>
                      <td className="py-2.5 pr-3 text-lumina-muted-foreground">{fmtDateShort(invoice.created_at)}</td>
                      <td className="py-2.5 pr-3 text-right tabular-nums">{invoice.credits}</td>
                      <td className="py-2.5 pr-3 text-right tabular-nums">{inr(invoice.total_amount)}</td>
                      <td className="py-2.5 pr-3">
                        <StudentBadge variant="success" appearance="solid">Paid</StudentBadge>
                      </td>
                      <td className="py-2.5 pr-3 text-xs text-lumina-muted-foreground">{invoice.txn_id}</td>
                      <td className="py-2.5">
                        <button
                          type="button"
                          className="text-xs font-semibold text-lumina-primary underline-offset-2 hover:underline"
                          onClick={() => setInvoiceOpen(invoice)}
                        >
                          View invoice
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </StudentCardContent>
      </StudentCard>

      {/* Earnings */}
      <StudentCard>
        <StudentCardHeader>
          <p className="text-sm font-medium">Fee settlement — earnings</p>
          <p className="mt-1 text-sm text-lumina-muted-foreground">
            Your share of each paid fee after the AARVETHU charge (₹250 application / ₹750 admission)
            is deducted. An application fee settles in 5 days and an admission fee reserves for 3
            days, then it is credited to holdings until the weekly payout.
          </p>
        </StudentCardHeader>
        <StudentCardContent>
          {earningsRows.length === 0 ? (
            <EmptyState title="No earnings yet" description="Application-fee shares appear here once students pay." icon={<I.Wallet size={28} />} />
          ) : (
            <div className="aur-scroll-x aur-scroll-fade overflow-x-auto">
              <table className="w-full min-w-[640px] text-sm">
                <thead>
                  <tr className="border-b border-lumina-border text-left text-[11px] font-medium text-lumina-muted-foreground">
                    <th className="py-2 pr-3 font-semibold">Date</th>
                    <th className="py-2 pr-3 font-semibold">Application</th>
                    <th className="py-2 pr-3 text-right font-semibold">College share</th>
                    <th className="py-2 pr-3 text-right font-semibold">AARVETHU charge</th>
                    <th className="py-2 font-semibold">Txn</th>
                  </tr>
                </thead>
                <tbody>
                  {earningsRows.map((row, index) => (
                    <tr key={`${row.created_at}-${index}`} className="border-b border-lumina-border/60">
                      <td className="py-2.5 pr-3 text-lumina-muted-foreground">{fmtDateShort(row.created_at)}</td>
                      <td className="py-2.5 pr-3 font-medium text-lumina-foreground">{row.application_number || '—'}</td>
                      <td className="py-2.5 pr-3 text-right tabular-nums">{inr(row.college_amount)}</td>
                      <td className="py-2.5 pr-3 text-right tabular-nums text-lumina-muted-foreground">
                        {inr(row.platform_amount)} <span className="text-[10px]">deducted from the fee</span>
                      </td>
                      <td className="py-2.5 text-xs text-lumina-muted-foreground">{row.txn_id}</td>
                    </tr>
                  ))}
                </tbody>
                <tfoot>
                  <tr className="border-t border-lumina-border font-semibold">
                    <td className="py-2.5 pr-3" colSpan={2}>Totals (all time)</td>
                    <td className="py-2.5 pr-3 text-right tabular-nums">{inr(earnings.collected_total)}</td>
                    <td className="py-2.5 pr-3 text-right tabular-nums text-lumina-muted-foreground">{inr(earnings.platform_fee_total)}</td>
                    <td />
                  </tr>
                </tfoot>
              </table>
            </div>
          )}
        </StudentCardContent>
      </StudentCard>

      {/* Payouts */}
      <StudentCard>
        <StudentCardHeader>
          <p className="text-sm font-medium">Payouts</p>
          <p className="mt-1 text-sm text-lumina-muted-foreground">AARVETHU Super Admin releases each weekly cycle. Read-only.</p>
        </StudentCardHeader>
        <StudentCardContent>
          {payouts.length === 0 ? (
            <EmptyState title="No payout cycles yet" description="The first weekly cycle creates a pending payout here." icon={<I.Award size={28} />} />
          ) : (
            <div className="aur-scroll-x aur-scroll-fade overflow-x-auto">
              <table className="w-full min-w-[640px] text-sm">
                <thead>
                  <tr className="border-b border-lumina-border text-left text-[11px] font-medium text-lumina-muted-foreground">
                    <th className="py-2 pr-3 font-semibold">Cycle</th>
                    <th className="py-2 pr-3 text-right font-semibold">Amount</th>
                    <th className="py-2 pr-3 font-semibold">Status</th>
                    <th className="py-2 font-semibold">Settled</th>
                  </tr>
                </thead>
                <tbody>
                  {payouts.map((payout, index) => (
                    <tr key={`${payout.cycle_end}-${index}`} className="border-b border-lumina-border/60">
                      <td className="py-2.5 pr-3 text-lumina-muted-foreground">
                        {fmtDateShort(payout.cycle_start)} → {fmtDateShort(payout.cycle_end)}
                      </td>
                      <td className="py-2.5 pr-3 text-right tabular-nums">{inr(payout.amount)}</td>
                      <td className="py-2.5 pr-3">
                        <StudentBadge variant={payout.status === 'settled' ? 'success' : 'warning'}>{payout.status}</StudentBadge>
                      </td>
                      <td className="py-2.5 text-xs text-lumina-muted-foreground">
                        {payout.settled_at ? `${fmtDateShort(payout.settled_at)}${payout.settled_by ? ` · ${payout.settled_by}` : ''}` : '—'}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </StudentCardContent>
      </StudentCard>

      <InvoiceDialog
        invoice={invoiceOpen}
        collegeName={data.college_name}
        open={invoiceOpen !== null}
        onClose={() => setInvoiceOpen(null)}
      />
    </div>
  );
}

function LedgerRow({ entry }: { entry: BillingLedgerEntry }) {
  return (
    <tr className="border-b border-lumina-border/60">
      <td className="py-2.5 pr-3 text-lumina-muted-foreground">{fmtDateShort(entry.created_at)}</td>
      <td className="py-2.5 pr-3 font-medium text-lumina-foreground">{LEDGER_LABEL[entry.kind] || entry.kind}</td>
      <td className="py-2.5 pr-3 text-lumina-muted-foreground">{entry.description || '—'}</td>
      <td className="py-2.5 pr-3 text-xs text-lumina-muted-foreground">{entry.reference || '—'}</td>
      <td className={`py-2.5 pr-3 text-right font-semibold tabular-nums ${entry.credits < 0 ? 'text-red-600' : 'text-green-700'}`}>
        {entry.credits > 0 ? `+${entry.credits}` : entry.credits}
      </td>
      <td className="py-2.5 pr-3 text-right tabular-nums">{entry.balance_after}</td>
      <td className="py-2.5">
        {entry.invoice_number ? (
          <span className="text-xs font-medium text-lumina-foreground">{entry.invoice_number}</span>
        ) : (
          <span className="text-xs text-lumina-muted-foreground">—</span>
        )}
      </td>
    </tr>
  );
}

function TopUpCard({
  balance,
  pending,
  topupError,
  paidMessage,
  onTopUp,
}: {
  balance: number;
  pending: boolean;
  topupError: unknown;
  paidMessage: string | null;
  onTopUp: (credits: number) => void;
}) {
  const [credits, setCredits] = useState('2000');
  return (
    <StudentCard>
      <StudentCardHeader>
        <p className="text-sm font-medium">Top up credits</p>
        <p className="mt-1 text-sm text-lumina-muted-foreground">
          Top-up through the payment gateway. Minimum credit purchase ₹2,000
          (1 Credit = ₹1, valid 365 days). An invoice is issued with every purchase.
        </p>
      </StudentCardHeader>
      <StudentCardContent>
        {topupError ? (
          <StudentInlineError className="mb-4">
            {topupError instanceof Error ? topupError.message : String(topupError)}
          </StudentInlineError>
        ) : null}
        {paidMessage ? (
          <p className="mb-4 rounded-2xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm font-semibold text-emerald-800">
            {paidMessage}
          </p>
        ) : null}
        <div className="flex flex-wrap items-end gap-3">
          <div>
            <label htmlFor="billing-credits" className="mb-1 block text-xs font-medium text-lumina-muted-foreground">Credits</label>
            <input
              id="billing-credits"
              type="number"
              min={2000}
              max={10000}
              value={credits}
              onChange={(event) => setCredits(event.target.value)}
              className="aur-input w-32 rounded-xl px-3 py-2.5 text-sm outline-none"
            />
          </div>
          <Btn tone="action" className="min-h-[40px]" disabled={pending || Number(credits) < 2000 || Number(credits) > 10000} onClick={() => onTopUp(Number(credits))}>
            {pending ? 'Processing...' : 'Top Up Credits'}
          </Btn>
          <span className="pb-2.5 text-xs text-lumina-muted-foreground">Balance: {balance} credits</span>
        </div>
      </StudentCardContent>
    </StudentCard>
  );
}

// Month keys (YYYY-MM) for the last 12 months, newest first, for the
// consolidated statement picker.
function recentMonths(count = 12): { value: string; label: string }[] {
  const out: { value: string; label: string }[] = [];
  const now = new Date();
  for (let i = 0; i < count; i++) {
    const d = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() - i, 1));
    out.push({
      value: d.toISOString().slice(0, 7),
      label: d.toLocaleDateString('en-IN', { month: 'long', year: 'numeric', timeZone: 'UTC' }),
    });
  }
  return out;
}

// MonthlyReportCard — the AY 2027–28 "Monthly Consolidated Billing Report".
// One calendar month over the separate credits ledger (credits bought and
// spent) and settlement ledger (the college's share, the AARVETHU charge
// deducted from it, and the payout cycles that closed). Every figure comes
// from GET /college/billing/monthly; nothing is estimated here.
function MonthlyReportCard({ collegeName }: { collegeName?: string }) {
  const months = useMemo(() => recentMonths(), []);
  const [month, setMonth] = useState(months[0]?.value ?? '');
  const { data, isLoading, error } = useBillingMonthly(month);
  const [exporting, setExporting] = useState(false);
  const { notify } = useToast();

  const monthLabel = months.find((m) => m.value === month)?.label ?? month;

  async function download() {
    if (!data) return;
    setExporting(true);
    try {
      const XLSX = await import('xlsx');
      const book = XLSX.utils.book_new();
      const summary = [
        { Item: 'College', Value: data.college_name || collegeName || '' },
        { Item: 'Statement month', Value: month },
        { Item: 'Credits purchased', Value: data.credits_purchased },
        { Item: 'Credits spent', Value: data.credits_spent },
        { Item: 'Purchase invoices (₹)', Value: data.purchased_amount },
        { Item: 'College settlement (₹)', Value: data.college_earned },
        { Item: 'AARVETHU charges deducted (₹)', Value: data.platform_charges },
        { Item: 'Application fees settled (₹)', Value: data.application_fees },
        { Item: 'Admission fees settled (₹)', Value: data.admission_fees },
        { Item: 'Application service charges (₹250 each)', Value: data.application_charge },
        { Item: 'Confirmed admission charges (₹750 each)', Value: data.admission_charge },
        { Item: 'Payouts settled (₹)', Value: data.payouts_settled },
        { Item: 'Payouts pending (₹)', Value: data.payouts_pending },
        
      ];
      XLSX.utils.book_append_sheet(book, XLSX.utils.json_to_sheet(summary), 'Summary');
      XLSX.utils.book_append_sheet(book, XLSX.utils.json_to_sheet(data.ledger.map((e) => ({
        Date: fmtDateShort(e.created_at),
        Type: LEDGER_LABEL[e.kind] || e.kind,
        Description: e.description,
        Reference: e.reference || '',
        Credits: e.credits,
        'Balance after': e.balance_after,
        Invoice: e.invoice_number || '',
      }))), 'Credits ledger');
      XLSX.utils.book_append_sheet(book, XLSX.utils.json_to_sheet(data.invoices.map((i) => ({
        Invoice: i.invoice_number,
        Issued: fmtDateShort(i.created_at),
        Credits: i.credits,
        Amount: i.total_amount,
        Status: i.status,
        'Txn ID': i.txn_id,
      }))), 'Invoices');
      XLSX.writeFile(book, `billing-statement-${month}.xlsx`);
      notify('Monthly statement exported.');
    } catch {
      notify('Export failed. Please try again.');
    } finally {
      setExporting(false);
    }
  }

  return (
    <StudentCard>
      <StudentCardHeader>
        <div className="flex flex-wrap items-end justify-between gap-3">
          <div>
            <p className="text-sm font-bold uppercase tracking-wide">Monthly consolidated statement</p>
            <p className="mt-1 text-sm text-lumina-muted-foreground">
              One calendar month of credits and settlement — separate ledgers, never mixed.
            </p>
          </div>
          <div className="flex flex-wrap items-end gap-2">
            <TSelect
              value={month}
              onChange={(event) => setMonth(event.target.value)}
              className="sm:w-auto"
              aria-label="Statement month"
            >
              {months.map((m) => (
                <option key={m.value} value={m.value}>{m.label}</option>
              ))}
            </TSelect>
            <Btn size="sm" variant="outline" disabled={!data || exporting} onClick={download}>
              <I.Download size={15} /> {exporting ? 'Exporting...' : 'Download month'}
            </Btn>
          </div>
        </div>
      </StudentCardHeader>
      <StudentCardContent>
        {error ? (
          <StudentInlineError>
            {error instanceof Error ? error.message : 'Unable to load the monthly statement.'}
          </StudentInlineError>
        ) : isLoading || !data ? (
          <StudentSkeleton className="h-32 rounded-2xl" />
        ) : (
          <>
            <div className="grid gap-2 sm:grid-cols-2 xl:grid-cols-4">
              {[
                ['Credits purchased', `${data.credits_purchased}`],
                ['Credits spent', `${data.credits_spent}`],
                ['Purchase invoices', inr(data.purchased_amount)],
                ['College settlement', inr(data.college_earned)],
                ['AARVETHU charges deducted', inr(data.platform_charges)],
                ['Application fees settled', inr(data.application_fees)],
                ['Admission fees settled', inr(data.admission_fees)],
                ['Payouts settled / pending', `${inr(data.payouts_settled)} / ${inr(data.payouts_pending)}`],
              ].map(([label, value]) => (
                <div key={label} className="rounded-2xl border border-lumina-border p-3">
                  <p className="text-[11px] uppercase tracking-wide text-lumina-muted-foreground">{label}</p>
                  <p className="mt-1 text-lg font-bold tabular-nums text-lumina-foreground">{value}</p>
                </div>
              ))}
            </div>
            <p className="mt-3 text-[11px] text-lumina-muted-foreground">
              {monthLabel}: ₹250 is deducted from each paid application fee and ₹750 from each
              confirmed admission, before the remainder settles to your college. Ledger —
              no real money moves.
            </p>
          </>
        )}
      </StudentCardContent>
    </StudentCard>
  );
}