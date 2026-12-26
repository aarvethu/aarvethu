"use client";
import { useState } from "react";
import { Btn, Field, TInput } from "@/components/ui";
import {
  StudentCard,
  StudentCardContent,
  StudentCardHeader,
  StudentCardTitle,
} from "@/components/ui/student-card";
import {
  StudentBadge,
  StudentInlineError,
  StudentSkeleton,
} from "@/components/ui/student-feedback";
import { useWallet } from "../hooks";
import { AnimatedNumber } from "@/components/ui/animated-number";
import { useRazorpayTopUp } from "@/lib/payments/razorpay";
import { MockCheckoutDialog } from "@/components/payments/mock-checkout-dialog";

export function WalletTab() {
  const wallet = useWallet();
  const topup = useRazorpayTopUp({
    purpose: "guide_wallet_topup",
    merchantName: "AARVETHU Guide Wallet",
    invalidateKeys: [["guide-wallet"]],
  });
  const busy = topup.phase === "creating" || topup.phase === "checkout" || topup.phase === "verifying";
  const [credits, setCredits] = useState("2000");
  if (wallet.isLoading)
    return <StudentSkeleton className="h-72 rounded-[32px]" />;
  return (
    <div className="grid gap-5 lg:grid-cols-12 items-stretch">
      <StudentCard className="lg:col-span-8">
        <StudentCardHeader>
          <p className="text-sm font-medium">
            Available balance
          </p>
          <p className="mt-2 text-3xl font-bold">
            <AnimatedNumber value={wallet.data?.balance ?? 0} /> credits
          </p>
          {(wallet.data?.reserved ?? 0) > 0 && (
            <p className="mt-2 text-sm font-semibold text-amber-700">
              +{wallet.data?.reserved} Under Review (reserved for external admission claim)
            </p>
          )}
        </StudentCardHeader>
        <StudentCardContent>
          {(wallet.error || topup.error) && (
            <StudentInlineError className="mb-4">
              {wallet.error?.message || topup.error}
            </StudentInlineError>
          )}
          {topup.phase === "paid" && (
            <p className="mb-4 rounded-2xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm font-semibold text-emerald-800">
              Payment confirmed. {topup.view?.credited_credits ?? 0} credits added to your wallet.
            </p>
          )}
          <div className="space-y-3">
            {wallet.data?.txns.map((t) => (
              <div
                key={t.id}
                className="flex items-center justify-between gap-3 rounded-2xl bg-lumina-secondary p-4"
              >
                <div>
                  <p className="font-semibold text-lumina-foreground">
                    {t.kind === "topup" ? "Wallet top-up" : t.note || t.kind.replaceAll("_", " ")}
                  </p>
                  <p className="text-[11px] text-lumina-muted-foreground">
                    {new Date(t.created_at).toLocaleString()}
                  </p>
                  {(() => {
                    const m = /revised expiry (\d{4}-\d{2}-\d{2})/.exec(t.note ?? "");
                    return m ? (
                      <p className="text-[11px] font-medium text-lumina-foreground">
                        Revised expiry: {m[1]}
                      </p>
                    ) : null;
                  })()}
                </div>
                <StudentBadge variant={t.amount > 0 ? "success" : "warning"}>
                  {t.amount > 0 ? "+" : ""}
                  {t.amount}
                </StudentBadge>
              </div>
            ))}
          </div>
          {!!wallet.data?.lots?.length && (
            <div className="mt-6 space-y-3">
              <h3 className="text-sm font-medium">Purchased credits</h3>
              <p className="text-xs text-lumina-muted-foreground">
                Valid 365 days; soonest-expiring used first.
              </p>
              {wallet.data.lots.map((lot) => (
                <div key={lot.id} className="flex items-center justify-between gap-3 rounded-2xl bg-lumina-secondary p-4">
                  <div>
                    <p className="font-semibold">{lot.remaining} of {lot.credits} credits left</p>
                    <p className="text-[11px] text-lumina-muted-foreground">
                      {lot.expires_at
                        ? `Expires ${new Date(lot.expires_at).toLocaleDateString("en-IN")}`
                        : "No expiry"}
                    </p>
                  </div>
                  <StudentBadge variant="success">
                    {lot.source === "topup" ? "Top-up" : lot.source.replaceAll("_", " ")}
                  </StudentBadge>
                </div>
              ))}
            </div>
          )}
          {!!wallet.data?.holds.length && (
            <div className="mt-6 space-y-3">
              <h3 className="text-sm font-medium">Guidance escrow</h3>
              {wallet.data.holds.map((hold) => (
                <div key={hold.id} className="flex items-center justify-between gap-3 rounded-2xl bg-lumina-secondary p-4">
                  <div>
                    <p className="font-semibold">{hold.amount} credits</p>
                    <p className="text-[11px] text-lumina-muted-foreground">Request {hold.request_id}</p>
                  </div>
                  <StudentBadge variant={hold.status === "captured" ? "success" : hold.status === "refunded" ? "info" : "warning"}>
                    {hold.status}
                  </StudentBadge>
                </div>
              ))}
            </div>
          )}
        </StudentCardContent>
      </StudentCard>
      <StudentCard className="lg:col-span-4">
        <StudentCardHeader>
          <StudentCardTitle>Wallet top-up</StudentCardTitle>
          <p className="mt-1 text-sm text-lumina-muted-foreground">
            Credits are added after payment confirmation.
          </p>
        </StudentCardHeader>
        <StudentCardContent>
          <Field label="Credits" hint="Min ₹2,000 · ₹1/credit · 365-day validity">
            <TInput
              type="number"
              min={2000}
              max={10000}
              value={credits}
              onChange={(e) => setCredits(e.target.value)}
            />
          </Field>
          <Btn
            full
            tone="action"
            className="mt-4 min-h-[40px]"
            disabled={busy || Number(credits) < 2000 || Number(credits) > 10000}
            onClick={() => topup.start(Number(credits))}
          >
            {busy ? "Processing…" : "Add credits"}
          </Btn>
          {topup.phase === "failed" && (
            <Btn full className="mt-2 min-h-[40px]" disabled={busy} onClick={() => topup.start(Number(credits))}>
              Retry payment
            </Btn>
          )}
        </StudentCardContent>
      </StudentCard>
      <MockCheckoutDialog
        order={topup.phase === "checkout" ? topup.pendingOrder : null}
        busy={topup.phase === "verifying"}
        onResult={(outcome) => topup.simulate(outcome)}
      />
    </div>
  );
}
