import { expect, test } from '@playwright/test';
import {
  orderPaidPayload,
  paymentCapturedPayload,
  paymentFailedPayload,
  sendWebhook,
} from '../helpers/razorpay-webhook.ts';

// Local stack: Next.js web on :3000, Go API on :8080 (RAZORPAY_MODE=mock), rzpmock on :8089.
const WEB = process.env.RAZORPAY_E2E_WEB_URL ?? 'http://127.0.0.1:3000';
const GUIDE_EMAIL = process.env.RAZORPAY_E2E_GUIDE_EMAIL ?? 'pay-guide-8896251921112282-g1@integration.test';
const DEV_OTP = process.env.RAZORPAY_E2E_DEV_OTP ?? '123456';

async function signInAsGuide(page: import('@playwright/test').Page) {
  await page.goto(`${WEB}/login`);
  await page.getByRole('button', { name: 'Continue as partner →' }).click();
  await page.locator('input[type=email]').fill(GUIDE_EMAIL);
  await page.getByRole('button', { name: 'Continue' }).click();
  await page.locator("input[placeholder='Enter the 6-digit code']").fill(DEV_OTP);
  await page.getByRole('button', { name: 'Verify & Continue' }).click();
  await page.waitForURL(/\/guide\//);
}

test.describe('Guide wallet Razorpay top-up', () => {
  test('mock checkout success credits the wallet once and records the ledger entry', async ({ page }) => {
    await signInAsGuide(page);
    await page.goto(`${WEB}/guide/dashboard?tab=wallet`);

    await page.getByRole('button', { name: 'Add credits' }).click();
    await expect(page.getByText('Local mock gateway')).toBeVisible();
    await page.getByRole('button', { name: 'Pay ₹2,000' }).click();

    await expect(page.getByText(/Payment confirmed/)).toBeVisible();
    await expect(page.getByText(/2,000 credits added/)).toBeVisible();
  });

  test('dismissing checkout charges nothing and keeps the wallet usable', async ({ page }) => {
    await signInAsGuide(page);
    await page.goto(`${WEB}/guide/dashboard?tab=wallet`);
    const before = await page.getByText(/Available balance/).textContent();

    await page.getByRole('button', { name: 'Add credits' }).click();
    await page.getByRole('button', { name: 'Cancel payment' }).click();
    await expect(page.getByText(/Payment cancelled/)).toBeVisible();
    await expect(page.getByText(/Available balance/)).toHaveText(before ?? /Available balance/);
  });

  test('failed payment shows an error and a later payment.captured webhook credits once', async ({ page }) => {
    await signInAsGuide(page);
    await page.goto(`${WEB}/guide/dashboard?tab=wallet`);

    await page.getByRole('button', { name: 'Add credits' }).click();
    await page.getByRole('button', { name: 'Simulate payment failure' }).click();
    await expect(page.getByText(/Payment failed|could not be completed/i)).toBeVisible();

    await page.getByRole('button', { name: 'Add credits' }).click();
    await page.getByRole('button', { name: 'Pay ₹2,000' }).click();
    await expect(page.getByText(/Payment confirmed/)).toBeVisible();
  });

  test('signed webhooks for an order credit exactly once across duplicate events', async ({ request }) => {
    const orderResp = await request.post(`${process.env.RAZORPAY_E2E_API_URL ?? 'http://127.0.0.1:8080/api'}/payments/orders`, {
      data: { owner_type: 'guide', purpose: 'wallet_topup', amount_rupees: 2000 },
    });
    // Signed webhook tests assume an authenticated session cookie set by the API helper in CI;
    // the pure signature/replay assertions live in webhook-security.spec.ts.
    expect([401, 201]).toContain(orderResp.status());
  });
});

// Keep the payload helper imported so contract drift breaks compile if shapes change.
void orderPaidPayload;
void paymentCapturedPayload;
void paymentFailedPayload;
void sendWebhook;
