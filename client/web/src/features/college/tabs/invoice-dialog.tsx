// features/college/tabs/invoice-dialog.tsx — a printable sandbox invoice for a
// credits purchase (user-directed 2026-09-26). The document is honest: the
// internal mock gateway collected no money, so it carries the sandbox line, a
// zero tax line and the rate it actually used.
'use client';
import { Btn, Modal } from '@/components/ui';
import { I } from '@/components/ui/icons';
import { StudentBadge } from '@/components/ui/student-feedback';
import { downloadPDF, viewPDF } from '@/lib/pdf';
import { fmtDateShort } from '@/lib/admissions-constants';
import type { BillingInvoice } from '@/features/college/hooks';

function inr(value: number): string {
  return `₹${Number(value).toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
}

export function invoiceLines(invoice: BillingInvoice, collegeName: string): string[] {
  return [
    'Demo / Sandbox — not a real financial document. No money was collected.',
    '',
    `Invoice number: ${invoice.invoice_number}`,
    `Issued: ${fmtDateShort(invoice.created_at)}`,
    `Bill to: ${collegeName || 'College'}`,
    '',
    `Credits purchase — sponsored placement: ${invoice.credits} credits @ ${inr(invoice.inr_per_credit)}`,
    `Subtotal: ${inr(invoice.subtotal)}`,
    `Tax: ${inr(invoice.tax_amount)} (sandbox — no tax applied)`,
    `Total: ${inr(invoice.total_amount)}`,
    `Status: ${invoice.status.toUpperCase()}`,
    `Gateway: ${invoice.gateway} · Txn: ${invoice.txn_id}`,
    '',
    'AARVETHU Credits are an internal sandbox ledger.',
  ];
}

export function InvoiceDialog({
  invoice,
  collegeName,
  open,
  onClose,
}: {
  invoice: BillingInvoice | null;
  collegeName?: string;
  open: boolean;
  onClose: () => void;
}) {
  if (!invoice) return null;
  const lines = invoiceLines(invoice, collegeName || '');
  return (
    <Modal open={open} onClose={onClose} wide title={`Invoice ${invoice.invoice_number}`}>
      <div className="space-y-4">
        <div className="rounded-2xl border border-amber-200 bg-amber-50 px-4 py-3 text-xs text-amber-800">
          Demo / Sandbox — not a real financial document. No money was collected.
        </div>

        <div className="rounded-2xl bg-lumina-secondary p-4">
          <div className="flex items-start justify-between gap-4">
            <div>
              <p className="text-sm font-bold uppercase tracking-wide text-lumina-foreground">AARVETHU</p>
              <p className="text-xs text-lumina-muted-foreground">Sponsored placement credits</p>
            </div>
            <StudentBadge variant={invoice.status === 'paid' ? 'success' : 'warning'}>
              {invoice.status === 'paid' ? 'Paid · sandbox' : invoice.status}
            </StudentBadge>
          </div>
          <div className="mt-4 grid gap-3 sm:grid-cols-2">
            <div>
              <p className="text-[11px] uppercase tracking-wide text-lumina-muted-foreground">Bill to</p>
              <p className="text-sm font-medium text-lumina-foreground">{collegeName || 'College'}</p>
            </div>
            <div className="sm:text-right">
              <p className="text-[11px] uppercase tracking-wide text-lumina-muted-foreground">Issued</p>
              <p className="text-sm font-medium text-lumina-foreground">{fmtDateShort(invoice.created_at)}</p>
            </div>
          </div>
        </div>

        <div className="rounded-2xl bg-lumina-secondary p-4">
          <div className="flex items-center justify-between gap-4 text-sm">
            <span className="text-lumina-foreground">Credits purchase — sponsored placement</span>
            <span className="font-medium tabular-nums text-lumina-foreground">
              {invoice.credits} credits @ {inr(invoice.inr_per_credit)}
            </span>
          </div>
          <div className="mt-3 space-y-1 border-t border-lumina-border pt-3 text-sm">
            <div className="flex justify-between"><span className="text-lumina-muted-foreground">Subtotal</span><span className="tabular-nums">{inr(invoice.subtotal)}</span></div>
            <div className="flex justify-between"><span className="text-lumina-muted-foreground">Tax</span><span className="tabular-nums">{inr(invoice.tax_amount)} (sandbox — no tax applied)</span></div>
            <div className="flex justify-between font-semibold"><span>Total</span><span className="tabular-nums">{inr(invoice.total_amount)}</span></div>
          </div>
          <p className="mt-3 text-xs text-lumina-muted-foreground">Gateway {invoice.gateway} · Txn {invoice.txn_id}</p>
        </div>

        <div className="flex flex-wrap justify-end gap-2">
          <Btn size="sm" variant="outline" onClick={() => viewPDF(`AARVETHU — Invoice ${invoice.invoice_number}`, lines)}>
            <I.File size={15} /> View PDF
          </Btn>
          <Btn size="sm" onClick={() => downloadPDF(`${invoice.invoice_number}.pdf`, `AARVETHU — Invoice ${invoice.invoice_number}`, lines)}>
            <I.Download size={15} /> Download
          </Btn>
        </div>
      </div>
    </Modal>
  );
}