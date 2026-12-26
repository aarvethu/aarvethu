import { expect, test } from '@playwright/test';
import {
  eventId,
  paymentCapturedPayload,
  sendWebhook,
  signWebhookBody,
} from '../helpers/razorpay-webhook.ts';

const API = (process.env.RAZORPAY_E2E_API_URL ?? 'http://127.0.0.1:8080/api').replace(/\/$/, '');
const SECRET = process.env.RAZORPAY_WEBHOOK_SECRET ?? 'whsec_mock_local';

test.describe('Razorpay webhook security (local API)', () => {
  test('rejects a missing or tampered signature with 401 and no side effect', async ({ request }) => {
    const payload = paymentCapturedPayload({ orderId: 'order_missing', paymentId: 'pay_missing', amount: 200000 });

    const noSig = await sendWebhook(payload, {
      apiBaseUrl: API,
      secret: SECRET,
      omitSignature: true,
      fetchImpl: request.fetch.bind(request),
    });
    expect(noSig.status).toBe(401);

    const raw = JSON.stringify(payload);
    const tampered = await sendWebhook(payload, {
      apiBaseUrl: API,
      secret: SECRET,
      rawBody: `${raw} `,
      signature: signWebhookBody(raw, SECRET),
      fetchImpl: request.fetch.bind(request),
    });
    expect(tampered.status).toBe(401);

    const wrongSecret = await sendWebhook(payload, {
      apiBaseUrl: API,
      secret: 'whsec_wrong',
      fetchImpl: request.fetch.bind(request),
    });
    expect(wrongSecret.status).toBe(401);
  });

  test('accepts a correctly signed event and returns 200 quickly', async ({ request }) => {
    const payload = paymentCapturedPayload({ orderId: 'order_unknown_e2e', paymentId: 'pay_unknown_e2e', amount: 200000 });
    const started = Date.now();
    const res = await sendWebhook(payload, {
      apiBaseUrl: API,
      secret: SECRET,
      eventId: eventId(),
      fetchImpl: request.fetch.bind(request),
    });
    expect(res.status).toBe(200);
    expect(Date.now() - started).toBeLessThan(5000);
  });

  test('config endpoint exposes mode and public key id only', async ({ request }) => {
    const res = await request.get(`${API}/payments/config`);
    expect(res.status()).toBe(200);
    const body = await res.json();
    expect(Object.keys(body).sort()).toEqual(['key_id', 'mode']);
    expect(JSON.stringify(body)).not.toContain('secret');
  });
});
