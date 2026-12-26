"use client";

import { useCallback, useRef, useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { api } from "@/lib/api-client";

export type PaymentPurpose = "guide_wallet_topup" | "college_sponsor_topup";

export type PaymentOrder = {
  order_id: string;
  razorpay_order_id: string;
  amount_paise: number;
  amount_rupees: number;
  currency: string;
  receipt: string;
  key_id: string;
  mode: "mock" | "test" | "live" | string;
};

export type PaymentOrderView = {
  id: string;
  purpose: string;
  amount_paise: number;
  amount_rupees: number;
  currency: string;
  status: string;
  credited_credits: number;
  razorpay_order_id?: string;
  razorpay_payment_id?: string;
};

export type MockPayOutcome = {
  outcome: "success" | "failed" | "dismissed";
  razorpay_order_id?: string;
  razorpay_payment_id?: string;
  razorpay_signature?: string;
  message?: string;
};

export type CheckoutPhase = "idle" | "creating" | "checkout" | "verifying" | "paid" | "failed" | "dismissed";

type RazorpayCheckoutOptions = {
  key: string;
  amount: number;
  currency: string;
  order_id: string;
  name: string;
  description?: string;
  prefill?: { name?: string; email?: string; contact?: string };
  theme?: { color?: string };
  handler: (resp: { razorpay_order_id: string; razorpay_payment_id: string; razorpay_signature: string }) => void;
  modal?: { ondismiss?: () => void; escape?: boolean };
};

type RazorpayInstance = { open: () => void; on?: (event: string, cb: (resp: unknown) => void) => void };

declare global {
  interface Window {
    Razorpay?: new (options: RazorpayCheckoutOptions) => RazorpayInstance;
  }
}

const CHECKOUT_SCRIPT_SRC = "https://checkout.razorpay.com/v1/checkout.js";
let checkoutScriptPromise: Promise<void> | null = null;

/** Lazily injects Razorpay's hosted checkout.js (never bundled). */
export function loadRazorpayCheckout(): Promise<void> {
  if (typeof window === "undefined") return Promise.reject(new Error("checkout requires a browser"));
  if (window.Razorpay) return Promise.resolve();
  if (!checkoutScriptPromise) {
    checkoutScriptPromise = new Promise<void>((resolve, reject) => {
      const existing = document.querySelector<HTMLScriptElement>(`script[src="${CHECKOUT_SCRIPT_SRC}"]`);
      if (existing) {
        existing.addEventListener("load", () => resolve(), { once: true });
        existing.addEventListener("error", () => reject(new Error("Could not load Razorpay checkout")), { once: true });
        if (window.Razorpay) resolve();
        return;
      }
      const script = document.createElement("script");
      script.src = CHECKOUT_SCRIPT_SRC;
      script.async = true;
      script.onload = () => resolve();
      script.onerror = () => {
        checkoutScriptPromise = null;
        reject(new Error("Could not load Razorpay checkout"));
      };
      document.body.appendChild(script);
    });
  }
  return checkoutScriptPromise;
}

export type RazorpayTopUpOptions = {
  purpose: PaymentPurpose;
  /** Displayed in the Razorpay checkout header. */
  merchantName: string;
  /** Query keys invalidated once a payment is verified. */
  invalidateKeys: string[][];
  /** Optional customer prefill for the hosted checkout. */
  prefill?: { name?: string; email?: string; contact?: string };
};

/**
 * Drives the full top-up flow: create server-side order -> Razorpay Checkout
 * (or the loopback mock dialog when the API reports RAZORPAY_MODE=mock) ->
 * POST /payments/verify. Amounts are always computed server-side from credits.
 */
export function useRazorpayTopUp(options: RazorpayTopUpOptions) {
  const qc = useQueryClient();
  const [phase, setPhase] = useState<CheckoutPhase>("idle");
  const [error, setError] = useState<string | null>(null);
  const [pendingOrder, setPendingOrder] = useState<PaymentOrder | null>(null);
  const [view, setView] = useState<PaymentOrderView | null>(null);
  const orderRef = useRef<PaymentOrder | null>(null);

  const reset = useCallback(() => {
    setPhase("idle");
    setError(null);
    setPendingOrder(null);
    setView(null);
    orderRef.current = null;
  }, []);

  const invalidate = useCallback(() => {
    for (const key of options.invalidateKeys) qc.invalidateQueries({ queryKey: key });
    qc.invalidateQueries({ queryKey: ["payment-orders"] });
  }, [qc, options.invalidateKeys]);

  const verify = useCallback(
    async (order: PaymentOrder, resp: { razorpay_order_id: string; razorpay_payment_id: string; razorpay_signature: string }) => {
      setPhase("verifying");
      try {
        const result = await api<PaymentOrderView>("/payments/verify", {
          method: "POST",
          body: JSON.stringify({
            order_id: order.order_id,
            razorpay_order_id: resp.razorpay_order_id,
            razorpay_payment_id: resp.razorpay_payment_id,
            razorpay_signature: resp.razorpay_signature,
          }),
        });
        setView(result);
        setPhase("paid");
        setPendingOrder(null);
        invalidate();
      } catch (e) {
        setError(e instanceof Error ? e.message : "Could not verify the payment.");
        setPhase("failed");
      }
    },
    [invalidate],
  );

  const start = useCallback(
    async (credits: number) => {
      setError(null);
      setView(null);
      setPhase("creating");
      let order: PaymentOrder;
      try {
        order = await api<PaymentOrder>("/payments/orders", {
          method: "POST",
          body: JSON.stringify({ purpose: options.purpose, credits }),
        });
      } catch (e) {
        setError(e instanceof Error ? e.message : "Could not start the payment.");
        setPhase("failed");
        return;
      }
      orderRef.current = order;
      setPendingOrder(order);
      setPhase("checkout");
      if (order.mode === "mock") return; // local rzpmock: the dialog calls mock-pay
      try {
        await loadRazorpayCheckout();
        const RazorpayCtor = window.Razorpay;
        if (!RazorpayCtor) throw new Error("Razorpay checkout unavailable");
        const rzp = new RazorpayCtor({
          key: order.key_id,
          amount: order.amount_paise,
          currency: order.currency,
          order_id: order.razorpay_order_id,
          name: options.merchantName,
          description: `${order.amount_rupees} credits top-up`,
          prefill: options.prefill,
          handler: (resp) => void verify(order, resp),
          modal: {
            ondismiss: () => {
              setPhase("dismissed");
              setPendingOrder(null);
              setError("Payment cancelled. No amount was charged.");
            },
          },
        });
        rzp.on?.("payment.failed", () => {
          setPhase("failed");
          setPendingOrder(null);
          setError("Payment failed at the bank. You can retry.");
        });
        rzp.open();
      } catch (e) {
        setError(e instanceof Error ? e.message : "Could not open Razorpay checkout.");
        setPhase("failed");
      }
    },
    [options.purpose, options.merchantName, options.prefill, verify],
  );

  /** Mock-mode only: simulate the checkout result through POST /mock-pay. */
  const simulate = useCallback(
    async (outcome: "success" | "failure" | "dismiss") => {
      const order = orderRef.current;
      if (!order) return;
      if (outcome === "dismiss") {
        setPhase("dismissed");
        setPendingOrder(null);
        setError("Payment cancelled. No amount was charged.");
        return;
      }
      setPhase("verifying");
      try {
        const res = await api<MockPayOutcome>(`/payments/orders/${order.order_id}/mock-pay`, {
          method: "POST",
          body: JSON.stringify({ outcome }),
        });
        if (res.outcome === "success" && res.razorpay_order_id && res.razorpay_payment_id && res.razorpay_signature) {
          setPendingOrder(null);
          await verify(order, {
            razorpay_order_id: res.razorpay_order_id,
            razorpay_payment_id: res.razorpay_payment_id,
            razorpay_signature: res.razorpay_signature,
          });
          return;
        }
        setPendingOrder(null);
        setError(res.message || "Payment failed. You can retry.");
        setPhase("failed");
      } catch (e) {
        setPendingOrder(null);
        setError(e instanceof Error ? e.message : "Payment failed. You can retry.");
        setPhase("failed");
      }
    },
    [verify],
  );

  return { phase, error, pendingOrder, view, start, simulate, reset };
}
