"use client";
import { Btn } from "@/components/ui";
import type { PaymentOrder } from "@/lib/payments/razorpay";

/**
 * Local rzpmock checkout sheet. Only rendered when the API runs with
 * RAZORPAY_MODE=mock (order.mode === "mock"); real mode opens Razorpay's
 * hosted checkout.js instead.
 */
export function MockCheckoutDialog({
  order,
  busy,
  onResult,
}: {
  order: PaymentOrder | null;
  busy: boolean;
  onResult: (outcome: "success" | "failure" | "dismiss") => void;
}) {
  if (!order) return null;
  const rupees = order.amount_rupees.toLocaleString("en-IN");
  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Mock Razorpay checkout"
      className="fixed inset-0 z-50 flex items-end justify-center bg-black/40 p-4 sm:items-center"
    >
      <div className="w-full max-w-sm rounded-2xl bg-white p-6 shadow-xl">
        <p className="text-[11px] font-bold uppercase tracking-wide text-lumina-muted-foreground">
          Local mock gateway
        </p>
        <p className="mt-2 text-3xl font-bold text-lumina-foreground">₹{rupees}</p>
        <p className="mt-1 text-sm text-lumina-muted-foreground">
          {order.amount_rupees} credits · Receipt {order.receipt}
        </p>
        <p className="mt-2 text-sm text-lumina-muted-foreground">
          No real money moves. Choose the simulated payment outcome.
        </p>
        <div className="mt-5 flex flex-col gap-2">
          <Btn full tone="action" className="min-h-[40px]" disabled={busy} onClick={() => onResult("success")}>
            Pay ₹{rupees}
          </Btn>
          <Btn full className="min-h-[40px]" disabled={busy} onClick={() => onResult("failure")}>
            Simulate payment failure
          </Btn>
          <Btn full className="min-h-[40px]" disabled={busy} onClick={() => onResult("dismiss")}>
            Cancel payment
          </Btn>
        </div>
      </div>
    </div>
  );
}
