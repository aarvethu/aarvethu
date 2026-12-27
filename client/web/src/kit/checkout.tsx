"use client";
import { useEffect, useState } from "react";
import { CheckCircle2, CircleAlert, Loader2, Lock } from "lucide-react";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { RadioGroup, RadioGroupItem } from "@/components/ui/radio-group";
import { cn } from "@/lib/utils";
import { createOrder, payAttempt, useDb } from "@/services";
import { inr } from "@/domain/rules";
import type { Order } from "@/domain/types";

/** Razorpay lifecycle: order (idempotent) → checkout → verify + webhook settle once → retry after a failed attempt → auto-refund when uncaptured. */
export function Checkout({ open, onClose, title, lines, spec, onPaid }: { open: boolean; onClose: () => void; title: string; lines: [string, number][]; spec: { purpose: Order["purpose"]; refId: string; amount: number; credits?: number }; onPaid?: (orderId: string) => void }) {
  const db = useDb(); const [orderId, setOrderId] = useState(""); const [method, setMethod] = useState("UPI"); const [upi, setUpi] = useState("");
  const [phase, setPhase] = useState<"form" | "busy" | "ok" | "failed" | "uncaptured">("form"); const [outcome, setOutcome] = useState<"captured" | "failed" | "uncaptured">("captured");
  useEffect(() => { if (open) { setPhase("form"); setOutcome("captured"); setOrderId(createOrder(spec)); } /* eslint-disable-next-line react-hooks/exhaustive-deps */ }, [open, spec.refId, spec.amount]);
  const order = db.orders.find((o) => o.id === orderId);
  const pay = () => { setPhase("busy"); setTimeout(() => { payAttempt(orderId, outcome, method); setPhase(outcome === "captured" ? "ok" : outcome); if (outcome === "captured") onPaid?.(orderId); setOutcome("captured"); }, 900); };
  return <Dialog open={open} onOpenChange={(o) => { if (!o && phase !== "busy") onClose(); }}><DialogContent className="gap-0 p-0 sm:max-w-md">
    <DialogHeader className="border-b px-5 py-4"><DialogTitle>{title}</DialogTitle><DialogDescription className="flex items-center gap-1.5"><Lock className="size-3" />Secure payment by Razorpay{orderId ? <span className="idcode ml-auto">{orderId}</span> : null}</DialogDescription></DialogHeader>
    <div className="px-5 py-4">
      <dl className="mb-4 space-y-1.5 border-b pb-3 text-sm">{lines.map(([k, v]) => <div key={k} className="flex justify-between"><dt className="text-muted-foreground">{k}</dt><dd className="num">{inr(v)}</dd></div>)}<div className="flex justify-between border-t pt-2 text-base font-semibold"><dt>Total</dt><dd className="num">{inr(spec.amount)}</dd></div></dl>
      {phase === "form" || phase === "failed" ? <>
        {phase === "failed" ? <div className="mb-3 flex gap-2 border-l-2 border-bad bg-bad-soft px-3 py-2 text-sm" role="alert"><CircleAlert className="mt-0.5 size-4 shrink-0 text-bad" /><div><div className="font-medium">Your bank declined this attempt</div>No money was taken. Your order is still open — try again or use another method. <span className="idcode">(BANK_DECLINED · attempt {order?.attempts.length ?? 1})</span></div></div> : null}
        <RadioGroup value={method} onValueChange={setMethod} className="mb-3 grid grid-cols-3 gap-2">{["UPI", "Card", "Netbanking"].map((m) => <Label key={m} className={cn("flex cursor-pointer items-center justify-center gap-2 rounded-md border px-2 py-2 text-sm", method === m && "border-primary bg-accent")}><RadioGroupItem value={m} className="sr-only" />{m}</Label>)}</RadioGroup>
        {method === "UPI" ? <div className="grid gap-1.5"><Label htmlFor="upi">UPI ID</Label><Input id="upi" value={upi} onChange={(e) => setUpi(e.target.value)} placeholder="name@okhdfcbank" /></div> : method === "Card" ? <div className="grid gap-2"><Input aria-label="Card number" placeholder="Card number" inputMode="numeric" /><div className="grid grid-cols-2 gap-2"><Input aria-label="Expiry" placeholder="MM / YY" /><Input aria-label="CVV" placeholder="CVV" /></div></div> : <p className="text-sm text-muted-foreground">You'll be taken to your bank to approve the payment.</p>}
        <Button className="mt-4 w-full" size="lg" onClick={pay}>{phase === "failed" ? "Try again · " : "Pay "}{inr(spec.amount)}</Button>
        <details className="mt-3 text-xs text-muted-foreground"><summary className="cursor-pointer">Reviewer options for this attempt</summary>
          <RadioGroup value={outcome} onValueChange={(v) => setOutcome(v as typeof outcome)} className="mt-2 gap-1.5">{([["captured", "Payment succeeds"], ["failed", "Bank declines (order stays open for retry)"], ["uncaptured", "Money debited but not captured (automatic refund)"]] as const).map(([v, l]) => <Label key={v} className="flex items-center gap-2 font-normal"><RadioGroupItem value={v} />{l}</Label>)}</RadioGroup></details>
      </> : phase === "busy" ? <div className="flex flex-col items-center gap-3 py-8 text-sm text-muted-foreground"><Loader2 className="size-6 animate-spin text-primary" />Confirming with your bank…</div>
      : phase === "ok" ? <div className="py-4 text-center"><CheckCircle2 className="mx-auto size-10 text-ok" /><p className="mt-2 text-lg font-semibold">Payment received</p><p className="text-sm text-muted-foreground">{inr(spec.amount)} paid by {method}. Reference <span className="idcode">{order?.paymentId}</span>{order?.invoiceNo ? <> · Invoice <span className="idcode">{order.invoiceNo}</span></> : null}</p><Button className="mt-4" onClick={onClose}>Done</Button></div>
      : <div className="py-2"><div className="flex gap-2 border-l-2 border-warn bg-warn-soft px-3 py-2 text-sm" role="alert"><CircleAlert className="mt-0.5 size-4 shrink-0 text-warn" /><div><div className="font-medium">Money left your account but the payment didn't complete</div>We've started an automatic refund of {inr(spec.amount)}. It reaches your bank in 5–7 working days and you can track it under Refunds. <span className="idcode">(DEBITED_NOT_CAPTURED)</span></div></div><div className="mt-4 flex justify-end gap-2"><Button variant="outline" onClick={onClose}>Close</Button><Button onClick={() => { setOrderId(createOrder(spec)); setPhase("form"); }}>Pay again</Button></div></div>}
    </div></DialogContent></Dialog>;
}
