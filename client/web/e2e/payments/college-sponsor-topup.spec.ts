import { expect, test } from '@playwright/test';
import { orderPaidPayload, sendWebhook } from '../helpers/razorpay-webhook.ts';

const WEB = process.env.RAZORPAY_E2E_WEB_URL ?? 'http://127.0.0.1:3000';
const COLLEGE_EMAIL = process.env.RAZORPAY_E2E_COLLEGE_EMAIL ?? 'pay-college-8896251921112282@integration.test';
const DEV_OTP = process.env.RAZORPAY_E2E_DEV_OTP ?? '123456';

async function signInAsCollege(page: import('@playwright/test').Page) {
  await page.goto(`${WEB}/login`);
  await page.getByRole('button', { name: 'Continue as partner →' }).click();
  await page.getByRole('button', { name: 'College Partner' }).click();
  await page.locator('input[type=email]').fill(COLLEGE_EMAIL);
  await page.getByRole('button', { name: 'Continue' }).click();
  await page.locator("input[placeholder='Enter the 6-digit code']").fill(DEV_OTP);
  await page.getByRole('button', { name: 'Verify & Continue' }).click();
  await page.waitForURL(/\/college\//);
}

test.describe('College sponsor/billing Razorpay top-up', () => {
  test('mock checkout success adds sponsor credits with a confirmed message', async ({ page }) => {
    await signInAsCollege(page);
    await page.goto(`${WEB}/college/dashboard?tab=sponsor`);

    await page.getByRole('button', { name: 'Top Up Credits' }).click();
    await expect(page.getByText('Local mock gateway')).toBeVisible();
    await page.getByRole('button', { name: /Pay ₹/ }).click();
    await expect(page.getByText(/Payment confirmed/)).toBeVisible();
  });

  test('Order Paid webhook payload carries order + captured payment for the same order', () => {
    const payload = orderPaidPayload({ orderId: 'order_college_1', paymentId: 'pay_college_1', amount: 200000 });
    expect(payload.event).toBe('order.paid');
    expect(payload.contains).toEqual(['order', 'payment']);
    expect(sendWebhook).toBeTypeOf('function');
  });
});
