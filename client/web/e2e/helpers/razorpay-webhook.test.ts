import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import type { AddressInfo } from 'node:net';
import {
  disputePayload,
  eventId,
  orderPaidPayload,
  paymentCapturedPayload,
  paymentFailedPayload,
  refundPayload,
  sendWebhook,
  signWebhookBody,
} from './razorpay-webhook.ts';

const SECRET = 'whsec_unit_test';

test('signWebhookBody matches HMAC-SHA256 hex of the raw body', () => {
  const body = JSON.stringify(paymentCapturedPayload({ orderId: 'order_1', paymentId: 'pay_1', amount: 200000 }));
  const sig = signWebhookBody(body, SECRET);
  assert.match(sig, /^[0-9a-f]{64}$/);
  assert.equal(sig, signWebhookBody(Buffer.from(body, 'utf8'), SECRET));
  assert.notEqual(sig, signWebhookBody(`${body} `, SECRET));
});

test('payload builders produce canonical entities', () => {
  const captured = paymentCapturedPayload({ orderId: 'order_1', paymentId: 'pay_1', amount: 200000 });
  assert.equal(captured.event, 'payment.captured');
  assert.equal((captured.payload.payment.entity as { order_id: string }).order_id, 'order_1');

  const paid = orderPaidPayload({ orderId: 'order_2', paymentId: 'pay_2', amount: 500000 });
  assert.equal(paid.event, 'order.paid');
  assert.ok(paid.payload.order && paid.payload.payment);

  const failed = paymentFailedPayload({ orderId: 'order_3', paymentId: 'pay_3', amount: 200000 });
  assert.equal(failed.event, 'payment.failed');
  assert.equal((failed.payload.payment.entity as { captured: boolean }).captured, false);

  const refund = refundPayload('refund.processed', {
    refundId: 'rfnd_1',
    paymentId: 'pay_1',
    orderId: 'order_1',
    amount: 50000,
    status: 'processed',
    amountRefunded: 50000,
  });
  assert.equal(refund.event, 'refund.processed');
  assert.equal((refund.payload.refund.entity as { status: string }).status, 'processed');

  const auto = refundPayload('refund.failed', {
    refundId: 'rfnd_2',
    paymentId: 'pay_1',
    orderId: 'order_1',
    amount: 200000,
    status: 'failed',
    captured: false,
  });
  assert.equal((auto.payload.payment.entity as { captured: boolean }).captured, false);

  const dispute = disputePayload('payment.dispute.created', {
    disputeId: 'disp_1',
    paymentId: 'pay_1',
    orderId: 'order_1',
    amount: 200000,
  });
  assert.equal(dispute.event, 'payment.dispute.created');
  assert.equal((dispute.payload.dispute.entity as { id: string }).id, 'disp_1');
});

test('eventId is unique and prefixed', () => {
  const a = eventId();
  const b = eventId();
  assert.match(a, /^evt_e2e_[0-9a-f]+$/);
  assert.notEqual(a, b);
});

test('sendWebhook posts signed raw body with a unique event id', async () => {
  const received: Array<{ headers: Record<string, unknown>; body: string }> = [];
  const server = createServer((req, res) => {
    let data = '';
    req.on('data', (chunk) => (data += chunk));
    req.on('end', () => {
      received.push({ headers: req.headers, body: data });
      res.writeHead(200, { 'content-type': 'application/json' });
      res.end('{"status":"ok"}');
    });
  });
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
  const port = (server.address() as AddressInfo).port;
  try {
    const payload = paymentCapturedPayload({ orderId: 'order_9', paymentId: 'pay_9', amount: 200000 });
    const result = await sendWebhook(payload, {
      apiBaseUrl: `http://127.0.0.1:${port}/api`,
      secret: SECRET,
      eventId: 'evt_fixed_1',
    });
    assert.equal(result.status, 200);
    assert.equal(result.body && (result.body as { status: string }).status, 'ok');
    assert.equal(received.length, 1);
    const got = received[0];
    assert.equal(got.headers['x-razorpay-event-id'], 'evt_fixed_1');
    assert.equal(got.headers['x-razorpay-signature'], signWebhookBody(got.body, SECRET));
    assert.equal(JSON.parse(got.body).event, 'payment.captured');

    await sendWebhook(payload, {
      apiBaseUrl: `http://127.0.0.1:${port}/api`,
      secret: SECRET,
      rawBody: '{"tampered":true}',
    });
    const tampered = received[1];
    assert.equal(
      tampered.headers['x-razorpay-signature'],
      signWebhookBody('{"tampered":true}', SECRET),
    );
  } finally {
    await new Promise<void>((resolve) => server.close(() => resolve()));
  }
});
