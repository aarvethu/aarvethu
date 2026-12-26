"use client";
import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { api, apiErrorMessage } from "@/lib/api-client";
import { Btn, TInput } from "@/components/ui";
import { StudentBadge, StudentInlineError, StudentSkeleton } from "@/components/ui/student-feedback";

type OrderRow = {
  id: string;
  purpose: string;
  amount_paise: number;
  amount_rupees: number;
  currency: string;
  status: string;
  receipt: string;
  razorpay_order_id?: string;
  razorpay_payment_id?: string;
  credited_credits: number;
  error_code?: string;
  error_reason?: string;
  created_at: string;
};

type RefundRow = {
  id: string;
  provider_refund_id?: string;
  amount_paise: number;
  amount_rupees: number;
  status: string;
  is_auto_refund: boolean;
  error_message?: string;
  created_at: string;
};

type DisputeRow = {
  id: string;
  order_id: string;
  provider_dispute_id: string;
  provider_payment_id?: string;
  amount_paise: number;
  amount_rupees: number;
  status: string;
  reason_code?: string;
  created_at: string;
};

type OrderDetail = OrderRow & { refunds?: RefundRow[]; disputes?: DisputeRow[] };

type WebhookEvent = {
  id: string;
  event_id: string;
  event_type: string;
  order_ref?: string;
  payment_ref?: string;
  process_status: string;
  attempts: number;
  last_error?: string;
  received_at: string;
};

function statusVariant(status: string) {
  if (status === "captured" || status === "processed" || status === "won") return "success" as const;
  if (status === "failed" || status === "lost") return "danger" as const;
  if (status === "refunded" || status === "partially_refunded" || status === "disputed" || status === "under_review") return "warning" as const;
  return "info" as const;
}

const fmt = (paise: number) => `₹${(paise / 100).toLocaleString("en-IN")}`;

/**
 * Razorpay gateway payments: order list, detail with refund trigger, and the
 * raw webhook inbox status (admin/support). Never shows secrets or raw PII.
 */
export function PaymentGatewayPanel() {
  const qc = useQueryClient();
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [refundRupees, setRefundRupees] = useState("");
  const [refundError, setRefundError] = useState<string | null>(null);
  const [refundOk, setRefundOk] = useState<string | null>(null);

  const orders = useQuery({
    queryKey: ["admin-payment-orders"],
    queryFn: () => api<{ orders: OrderRow[] }>("/payments/orders?limit=50"),
  });
  const webhooks = useQuery({
    queryKey: ["admin-payment-webhooks"],
    queryFn: () => api<{ events: WebhookEvent[] }>("/admin/payments/webhooks?limit=50"),
  });
  const disputes = useQuery({
    queryKey: ["admin-payment-disputes"],
    queryFn: () => api<{ disputes: DisputeRow[] }>("/admin/payments/disputes?limit=50"),
  });
  const detail = useQuery({
    queryKey: ["admin-payment-order", selectedId],
    queryFn: () => api<OrderDetail>(`/payments/orders/${selectedId}`),
    enabled: !!selectedId,
  });

  const refund = useMutation({
    mutationFn: (orderId: string) =>
      api<RefundRow>(`/admin/payments/${orderId}/refund`, {
        method: "POST",
        body: JSON.stringify({ amount_rupees: Number(refundRupees), speed: "normal" }),
      }),
    onSuccess: (r) => {
      setRefundError(null);
      setRefundOk(`Refund ${fmt(r.amount_paise)} is ${r.status}.`);
      setRefundRupees("");
      qc.invalidateQueries({ queryKey: ["admin-payment-orders"] });
      qc.invalidateQueries({ queryKey: ["admin-payment-order", selectedId] });
    },
    onError: (e) => {
      setRefundOk(null);
      setRefundError(apiErrorMessage(e, "Refund failed."));
    },
  });

  const selected = detail.data;
  const canRefund =
    selected && ["captured", "partially_refunded", "disputed"].includes(selected.status) && !!selected.razorpay_payment_id;

  return (
    <div className="space-y-6">
      <p className="text-sm font-bold uppercase tracking-wide">Payment Gateway</p>
      <div>
        <p className="mb-2 text-sm font-bold">Gateway Orders</p>
        {orders.isLoading ? (
          <StudentSkeleton className="h-24 w-full" />
        ) : orders.error ? (
          <StudentInlineError>{apiErrorMessage(orders.error, "Could not load gateway orders.")}</StudentInlineError>
        ) : (orders.data?.orders || []).length === 0 ? (
          <p className="text-sm text-lumina-muted-foreground">No gateway orders yet.</p>
        ) : (
          <div className="space-y-2">
            {(orders.data?.orders || []).map((o) => (
              <button
                key={o.id}
                type="button"
                onClick={() => {
                  setSelectedId(o.id);
                  setRefundError(null);
                  setRefundOk(null);
                }}
                className={`flex w-full flex-wrap items-center justify-between gap-2 rounded-2xl border p-3 text-left text-xs transition ${
                  selectedId === o.id ? "border-lumina-primary bg-lumina-muted/40" : "border-lumina-border bg-white"
                }`}
              >
                <span className="min-w-0">
                  <span className="block truncate font-semibold text-lumina-foreground">{o.receipt}</span>
                  <span className="block text-lumina-muted-foreground">
                    {o.purpose.replace(/_/g, " ")} · {new Date(o.created_at).toLocaleString("en-IN")}
                  </span>
                </span>
                <span className="flex shrink-0 items-center gap-2">
                  <span className="font-semibold text-lumina-foreground">{fmt(o.amount_paise)}</span>
                  <StudentBadge variant={statusVariant(o.status)}>{o.status.replace(/_/g, " ")}</StudentBadge>
                </span>
              </button>
            ))}
          </div>
        )}
      </div>

      {selectedId && (
        <div className="rounded-2xl border border-lumina-border bg-white p-4">
          <div className="mb-2 flex items-center justify-between gap-2">
            <p className="text-sm font-bold">Order detail</p>
            <Btn onClick={() => setSelectedId(null)}>Close</Btn>
          </div>
          {detail.isLoading ? (
            <StudentSkeleton className="h-20 w-full" />
          ) : detail.error ? (
            <StudentInlineError>{apiErrorMessage(detail.error, "Could not load order.")}</StudentInlineError>
          ) : selected ? (
            <div className="space-y-3 text-xs">
              <div className="grid grid-cols-1 gap-1 sm:grid-cols-2">
                <p><span className="text-lumina-muted-foreground">Receipt:</span> {selected.receipt}</p>
                <p><span className="text-lumina-muted-foreground">Amount:</span> {fmt(selected.amount_paise)}</p>
                <p><span className="text-lumina-muted-foreground">Status:</span> {selected.status}</p>
                <p><span className="text-lumina-muted-foreground">Credited:</span> {selected.credited_credits}</p>
                <p className="truncate"><span className="text-lumina-muted-foreground">Razorpay order:</span> {selected.razorpay_order_id || "—"}</p>
                <p className="truncate"><span className="text-lumina-muted-foreground">Razorpay payment:</span> {selected.razorpay_payment_id || "—"}</p>
                {selected.error_code && <p><span className="text-lumina-muted-foreground">Error:</span> {selected.error_code} {selected.error_reason}</p>}
              </div>
              {(selected.disputes || []).length > 0 && (
                <div>
                  <p className="mb-1 font-bold">Disputes</p>
                  <div className="space-y-1">
                    {(selected.disputes || []).map((d) => (
                      <p key={d.id} className="flex items-center justify-between gap-2">
                        <span className="truncate">{d.provider_dispute_id} · {d.reason_code || "dispute"} · {fmt(d.amount_rupees * 100)}</span>
                        <StudentBadge variant={statusVariant(d.status)}>{d.status.replace(/_/g, " ")}</StudentBadge>
                      </p>
                    ))}
                  </div>
                </div>
              )}
              {(selected.refunds || []).length > 0 && (
                <div>
                  <p className="mb-1 font-bold">Refunds</p>
                  <div className="space-y-1">
                    {(selected.refunds || []).map((r) => (
                      <p key={r.id} className="flex items-center justify-between gap-2">
                        <span className="truncate">
                          {fmt(r.amount_paise)} {r.is_auto_refund ? "(auto)" : ""} {r.error_message || ""}
                        </span>
                        <StudentBadge variant={statusVariant(r.status)}>{r.status}</StudentBadge>
                      </p>
                    ))}
                  </div>
                </div>
              )}
              {canRefund && (
                <div className="border-t border-lumina-border pt-3">
                  <p className="mb-1 font-bold">Issue refund</p>
                  <div className="flex flex-wrap items-end gap-2">
                    <label className="flex flex-col gap-1">
                      <span className="text-lumina-muted-foreground">Amount (₹, whole rupees)</span>
                      <TInput
                        type="number"
                        min={1}
                        value={refundRupees}
                        onChange={(e) => setRefundRupees(e.target.value)}
                        aria-label="Refund amount in rupees"
                      />
                    </label>
                    <Btn
                      tone="action"
                      className="min-h-[40px]"
                      disabled={refund.isPending || !refundRupees || Number(refundRupees) <= 0}
                      onClick={() => refund.mutate(selected.id)}
                    >
                      {refund.isPending ? "Refunding…" : "Refund"}
                    </Btn>
                  </div>
                  {refundError && <StudentInlineError className="mt-2">{refundError}</StudentInlineError>}
                  {refundOk && <p className="mt-2 font-semibold text-emerald-700">{refundOk}</p>}
                </div>
              )}
            </div>
          ) : null}
        </div>
      )}

      <div>
        <p className="mb-2 text-sm font-bold">Disputes</p>
        {disputes.isLoading ? (
          <StudentSkeleton className="h-24 w-full" />
        ) : disputes.error ? (
          <StudentInlineError>{apiErrorMessage(disputes.error, "Could not load disputes.")}</StudentInlineError>
        ) : (disputes.data?.disputes || []).length === 0 ? (
          <p className="text-sm text-lumina-muted-foreground">No gateway disputes raised.</p>
        ) : (
          <div className="space-y-2">
            {(disputes.data?.disputes || []).map((d) => (
              <div key={d.id} className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-lumina-border p-3 text-xs">
                <span className="min-w-0">
                  <span className="block truncate font-semibold">{d.provider_dispute_id}</span>
                  <span className="block truncate text-lumina-muted-foreground">
                    order {d.order_id} · {d.reason_code || "dispute"} · {new Date(d.created_at).toLocaleString("en-IN")}
                  </span>
                </span>
                <span className="flex shrink-0 items-center gap-2">
                  <span className="font-semibold text-lumina-foreground">{fmt(d.amount_paise)}</span>
                  <StudentBadge variant={statusVariant(d.status)}>{d.status.replace(/_/g, " ")}</StudentBadge>
                </span>
              </div>
            ))}
          </div>
        )}
      </div>

      <div>
        <p className="mb-2 text-sm font-bold">Webhook Events</p>
        {webhooks.isLoading ? (
          <StudentSkeleton className="h-24 w-full" />
        ) : webhooks.error ? (
          <StudentInlineError>{apiErrorMessage(webhooks.error, "Could not load webhook events.")}</StudentInlineError>
        ) : (webhooks.data?.events || []).length === 0 ? (
          <p className="text-sm text-lumina-muted-foreground">No webhook events received yet.</p>
        ) : (
          <div className="space-y-2">
            {(webhooks.data?.events || []).map((e) => (
              <div key={e.id} className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-lumina-border p-3 text-xs">
                <span className="min-w-0">
                  <span className="block truncate font-semibold">{e.event_type}</span>
                  <span className="block truncate text-lumina-muted-foreground">
                    {e.event_id} · {e.order_ref || e.payment_ref || "—"} · {new Date(e.received_at).toLocaleString("en-IN")}
                  </span>
                  {e.last_error && <span className="block text-lumina-muted-foreground">{e.last_error}</span>}
                </span>
                <StudentBadge variant={statusVariant(e.process_status)}>{e.process_status}</StudentBadge>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
