import { expect, test } from '@playwright/test';

const WEB = process.env.RAZORPAY_E2E_WEB_URL ?? 'http://127.0.0.1:3000';
const GUIDE_EMAIL = process.env.RAZORPAY_E2E_GUIDE_EMAIL ?? 'pay-guide-8896251921112282-g1@integration.test';
const DEV_OTP = process.env.RAZORPAY_E2E_DEV_OTP ?? '123456';

for (const viewport of [
  { name: 'mobile', width: 390, height: 844 },
  { name: 'desktop', width: 1280, height: 720 },
]) {
  test(`guide wallet and mock checkout render without overflow at ${viewport.name} (${viewport.width}x${viewport.height})`, async ({ page }) => {
    await page.setViewportSize({ width: viewport.width, height: viewport.height });
    const consoleErrors: string[] = [];
    page.on('console', (msg) => {
      if (msg.type() === 'error') consoleErrors.push(msg.text());
    });

    await page.goto(`${WEB}/login`);
    await page.getByRole('button', { name: 'Continue as partner →' }).click();
    await page.locator('input[type=email]').fill(GUIDE_EMAIL);
    await page.getByRole('button', { name: 'Continue' }).click();
    await page.locator("input[placeholder='Enter the 6-digit code']").fill(DEV_OTP);
    await page.getByRole('button', { name: 'Verify & Continue' }).click();
    await page.waitForURL(/\/guide\//);

    await page.goto(`${WEB}/guide/dashboard?tab=wallet`);
    await expect(page.getByRole('button', { name: 'Add credits' })).toBeVisible();
    const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
    expect(overflow).toBeLessThanOrEqual(1);

    await page.getByRole('button', { name: 'Add credits' }).click();
    await expect(page.getByText('Local mock gateway')).toBeVisible();
    for (const label of ['Pay ₹2,000', 'Simulate payment failure', 'Cancel payment']) {
      const box = await page.getByRole('button', { name: label }).boundingBox();
      expect(box, `${label} should be laid out`).not.toBeNull();
      expect(box!.width).toBeGreaterThan(80);
    }
    await page.getByRole('button', { name: 'Cancel payment' }).click();
    expect(consoleErrors.filter((e) => !/webpack-hmr|ERR_INVALID_HTTP_RESPONSE/.test(e))).toEqual([]);
  });
}
