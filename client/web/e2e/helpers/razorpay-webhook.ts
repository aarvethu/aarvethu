import { createHmac, randomBytes } from 'node:crypto';

export type RazorpayEventName =
  | 'order.paid'
  | 'payment.authorized'
  | 'payment.captured'
  | 'payment.failed'
  | 'refund.created'
  | 'refund.processed'
  | 'refund.failed'
  | 'payment.dispute.created'
  | 'payment.dispute.action_required'
  | 'payment.dispute.under_review'
  | 'payment.dispute.won'
  | 'payment.dispute.lost'
  | 'payment.dispute.closed';

export type WebhookOrder = {
  id: string;
  entity: 'order';
  amount: number;
  amount_paid: number;
  amount_due: number;
  currency: string;
  receipt: string;
  status: string;
  attempts: number;
};

export type WebhookPayment = {
  id: string;
  entity: 'payment';
  order_id: string;
  amount: number;
  currency: string;
  status: string;
  captured: boolean;
  method: string;
  amount_refunded: number;
  error_code?: string;
  error_reason?: string;
  error_source?: string;
  error_step?: string;
  error_description?: string;
};

export type WebhookRefund = {
  id: string;
  entity: 'refund';
  payment_id: string;
  amount: number;
  currency: string;
  status: string;
  notes?: Record<string, string>;
  created_at?: number;
};

export type WebhookDispute = {
  id: string;
  entity: 'dispute';
  payment_id: string;
  amount: number;
  currency: string;
  status: string;
  reason_code?: string;
  reason_description?: string;
};

export type RazorpayWebhookPayload = {
  entity: 'event';
  account_id: string;
  event: RazorpayEventName;
  contains: string[];
  payload: Record<string, { entity: unknown }>;
  created_at: number;
};

export function signWebhookBody(rawBody: string | Buffer, secret: string): string {
  return createHmac('sha256', secret).update(rawBody).digest('hex');
}

export function eventId(): string {
  return `evt_e2e_${randomBytes(12).toString('hex')}`;
}

export function paymentCapturedPayload(input: {
  orderId: string;
  paymentId: string;
  amount: number;
  currency?: string;
  receipt?: string;
  captured?: boolean;
}): RazorpayWebhookPayload {
  const now = Math.floor(Date.now() / 1000);
  return {
    entity: 'event',
    account_id: 'acc_e2e',
    event: 'payment.captured',
    contains: ['payment'],
    payload: {
      payment: {
        entity: {
          id: input.paymentId,
          entity: 'payment',
          order_id: input.orderId,
          amount: input.amount,
          currency: input.currency ?? 'INR',
          status: 'captured',
          captured: input.captured ?? true,
          method: 'upi',
          amount_refunded: 0,
        },
      },
    },
    created_at: now,
  };
}

export function orderPaidPayload(input: {
  orderId: string;
  paymentId: string;
  amount: number;
  currency?: string;
  receipt?: string;
}): RazorpayWebhookPayload {
  const now = Math.floor(Date.now() / 1000);
  const currency = input.currency ?? 'INR';
  const order: WebhookOrder = {
    id: input.orderId,
    entity: 'order',
    amount: input.amount,
    amount_paid: input.amount,
    amount_due: 0,
    currency,
    receipt: input.receipt ?? `rcpt_${input.orderId}`,
    status: 'paid',
    attempts: 1,
  };
  const payment: WebhookPayment = {
    id: input.paymentId,
    entity: 'payment',
    order_id: input.orderId,
    amount: input.amount,
    currency,
    status: 'captured',
    captured: true,
    method: 'upi',
    amount_refunded: 0,
  };
  return {
    entity: 'event',
    account_id: 'acc_e2e',
    event: 'order.paid',
    contains: ['order', 'payment'],
    payload: { order: { entity: order }, payment: { entity: payment } },
    created_at: now,
  };
}

export function paymentFailedPayload(input: {
  orderId: string;
  paymentId: string;
  amount: number;
  currency?: string;
  reason?: string;
}): RazorpayWebhookPayload {
  const now = Math.floor(Date.now() / 1000);
  return {
    entity: 'event',
    account_id: 'acc_e2e',
    event: 'payment.failed',
    contains: ['payment'],
    payload: {
      payment: {
        entity: {
          id: input.paymentId,
          entity: 'payment',
          order_id: input.orderId,
          amount: input.amount,
          currency: input.currency ?? 'INR',
          status: 'failed',
          captured: false,
          method: 'upi',
          amount_refunded: 0,
          error_code: 'BAD_REQUEST_ERROR',
          error_reason: input.reason ?? 'payment_failed',
          error_source: 'gateway',
          error_step: 'payment_authentication',
          error_description: 'Payment failed at the bank',
        },
      },
    },
    created_at: now,
  };
}

export function refundPayload(
  event: 'refund.created' | 'refund.processed' | 'refund.failed',
  input: {
    refundId: string;
    paymentId: string;
    orderId: string;
    amount: number;
    currency?: string;
    status: string;
    captured?: boolean;
    amountRefunded?: number;
  },
): RazorpayWebhookPayload {
  const now = Math.floor(Date.now() / 1000);
  const refund: WebhookRefund = {
    id: input.refundId,
    entity: 'refund',
    payment_id: input.paymentId,
    amount: input.amount,
    currency: input.currency ?? 'INR',
    status: input.status,
    created_at: now,
  };
  return {
    entity: 'event',
    account_id: 'acc_e2e',
    event,
    contains: ['refund', 'payment'],
    payload: {
      refund: { entity: refund },
      payment: {
        entity: {
          id: input.paymentId,
          entity: 'payment',
          order_id: input.orderId,
          amount: input.amount,
          currency: input.currency ?? 'INR',
          status: 'captured',
          captured: input.captured ?? true,
          method: 'upi',
          amount_refunded: input.amountRefunded ?? 0,
        },
      },
    },
    created_at: now,
  };
}

export function disputePayload(
  event: Extract<RazorpayEventName, `payment.dispute.${string}`>,
  input: { disputeId: string; paymentId: string; orderId: string; amount: number; currency?: string },
): RazorpayWebhookPayload {
  const now = Math.floor(Date.now() / 1000);
  const status = event.split('.').pop() ?? 'created';
  const dispute: WebhookDispute = {
    id: input.disputeId,
    entity: 'dispute',
    payment_id: input.paymentId,
    amount: input.amount,
    currency: input.currency ?? 'INR',
    status,
    reason_code: 'chargeback',
    reason_description: 'Customer disputed the payment',
  };
  return {
    entity: 'event',
    account_id: 'acc_e2e',
    event,
    contains: ['dispute', 'payment'],
    payload: {
      dispute: { entity: dispute },
      payment: {
        entity: {
          id: input.paymentId,
          entity: 'payment',
          order_id: input.orderId,
          amount: input.amount,
          currency: input.currency ?? 'INR',
          status: 'captured',
          captured: true,
          method: 'upi',
          amount_refunded: 0,
        },
      },
    },
    created_at: now,
  };
}

export type SendWebhookOptions = {
  apiBaseUrl?: string;
  secret?: string;
  eventId?: string;
  /** Override the computed signature (for negative tests). */
  signature?: string;
  /** Send raw body bytes instead of the payload (for tamper tests). */
  rawBody?: string | Buffer;
  omitSignature?: boolean;
  omitEventId?: boolean;
  fetchImpl?: typeof fetch;
  headers?: Record<string, string>;
};

export type SendWebhookResult = {
  status: number;
  body: unknown;
  eventId: string;
  signature: string;
};

/** Signs and POSTs a canonical Razorpay webhook to the local API. */
export async function sendWebhook(
  payload: RazorpayWebhookPayload,
  options: SendWebhookOptions = {},
): Promise<SendWebhookResult> {
  const apiBaseUrl = (options.apiBaseUrl ?? process.env.RAZORPAY_E2E_API_URL ?? 'http://127.0.0.1:8080/api').replace(/\/$/, '');
  const secret = options.secret ?? process.env.RAZORPAY_WEBHOOK_SECRET;
  if (!secret) throw new Error('RAZORPAY_WEBHOOK_SECRET is required to sign local webhook tests');
  const doFetch = options.fetchImpl ?? fetch;
  const rawBody = options.rawBody ?? JSON.stringify(payload);
  const signature = options.signature ?? signWebhookBody(rawBody, secret);
  const id = options.eventId ?? eventId();
  const headers: Record<string, string> = {
    'content-type': 'application/json',
    ...(options.omitSignature ? {} : { 'X-Razorpay-Signature': signature }),
    ...(options.omitEventId ? {} : { 'X-Razorpay-Event-Id': id }),
    ...(options.headers ?? {}),
  };
  const res = await doFetch(`${apiBaseUrl}/webhooks/razorpay`, {
    method: 'POST',
    headers,
    body: typeof rawBody === 'string' ? rawBody : new Uint8Array(rawBody),
  });
  const text = await res.text();
  let body: unknown = text;
  try {
    body = text ? JSON.parse(text) : null;
  } catch {
    // keep raw text for non-JSON error responses
  }
  return { status: res.status, body, eventId: id, signature };
}
