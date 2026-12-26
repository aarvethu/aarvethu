import { expect, test } from '@playwright/test';
import { refundPayload, sendWebhook } from '../helpers/razorpay-webhook.ts';

const WEB = process.env.RAZORPAY_E2E_WEB_URL ?? 'http://127.0.0.1:3000';
const ADMIN_EMAIL = process.env.RAZORPAY_E2E_ADMIN_EMAIL ?? 'pay-admin-8896251921112282-a1@integration.test';
const DEV_OTP = process.env.RAZORPAY_E2E_DEV_OTP ?? '123456';
const API = (process.env.RAZORPAY_E2E_API_URL ?? 'http://127.0.0.1:8080/api').replace(/\/$/, '');

test.describe('Admin payment gateway console', () => {
  test('shows gateway orders, webhook events and refunds a captured payment partially', async ({ page }) => {
    await page.goto(`${WEB}/login`);
    await page.getByRole('button', { name: 'Continue as partner →' }).click();
    await page.locator('input[type=email]').fill(ADMIN_EMAIL);
    await page.getByRole('button', { name: 'Continue' }).click();
    await page.locator("input[placeholder='Enter the 6-digit code']").fill(DEV_OTP);
    await page.getByRole('button', { name: 'Verify & Continue' }).click();
    await page.waitForURL(/\/admin\//);

    await page.goto(`${WEB}/admin/dashboard?tab=payments`);
    await expect(page.getByText('Gateway Orders')).toBeVisible();
    await expect(page.getByText('Webhook Events')).toBeVisible();

    const firstOrder = page.locator('button', { hasText: /order_|pay_/ }).first();
    await firstOrder.click();
    await expect(page.getByText('Order detail')).toBeVisible();
    await page.getByLabel('Refund amount in rupees').fill('100');
    await page.getByRole('button', { name: 'Refund', exact: true }).click();
    await expect(page.getByText(/Refund .* is /)).toBeVisible();
  });

  test('refund.processed webhook payload targets the captured refund', () => {
    const payload = refundPayload('refund.processed', {
      refundId: 'rfnd_e2e_1',
      paymentId: 'pay_e2e_1',
      orderId: 'order_e2e_1',
      amount: 10000,
      status: 'processed',
      amountRefunded: 10000,
    });
    expect(payload.event).toBe('refund.processed');
    expect((payload.payload.payment.entity as { captured: boolean }).captured).toBe(true);
    expect(sendWebhook).toBeTypeOf('function');
    expect(API).toMatch(/^http/);
  });
});
