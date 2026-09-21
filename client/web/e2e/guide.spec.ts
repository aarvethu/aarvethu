import { expect, test, type Page } from '@playwright/test';

test.skip(!!process.env.CI, 'Local-only smoke suite: requires the API, Valkey, and a seeded Neon dev database.');

async function loginGuide(page: Page) {
  await page.goto('/login');
  await page.getByRole('button', { name: 'Continue with partner login' }).click();
  await page.getByRole('button', { name: /Student Guide/ }).click();
  await page.getByRole('button', { name: 'Log in' }).click();
  await expect(page.getByRole('heading', { name: 'Student Guide' })).toBeVisible();
}

async function loginStudent(page: Page) {
  await page.goto('/login');
  await page.getByRole('button', { name: /Student 9876543210/ }).click();
  await page.getByRole('button', { name: 'Send OTP' }).click();
  await page.getByRole('button', { name: 'Verify & log in' }).click();
  await expect(page).toHaveURL(/\/dashboard/);
}

// Regression for the stale/poisoned aarvethu_at cookie bug: a garbage access
// cookie must not veto a pre-session login (server Fix 1), and a failed login
// must surface the server's real error instead of a generic 401 (client Fix 2).
async function loginGuideWithGarbageCookie(page: Page) {
  // Seed a garbage access cookie so the pre-fix middleware would 401 the login.
  await page.context().addCookies([
    { name: 'aarvethu_at', value: 'garbage-token', url: 'http://localhost:3000' },
  ]);
  await page.goto('/login');
  await page.getByRole('button', { name: 'Continue with partner login' }).click();
  await page.getByRole('button', { name: /Student Guide/ }).click();
  await page.getByRole('button', { name: 'Log in' }).click();
  await expect(page.getByRole('heading', { name: 'Student Guide' })).toBeVisible();
}

test.describe.serial('Student Guide portal smoke', () => {
  test('guide logs in on first attempt despite a garbage aarvethu_at cookie', async ({ page }) => {
    await loginGuideWithGarbageCookie(page);
    await expect(page.getByText('Credits', { exact: true })).toBeVisible();
  });

  test('wrong password surfaces the server error message', async ({ page }) => {
    await page.goto('/login');
    await page.getByRole('button', { name: 'Continue with partner login' }).click();
    await page.getByRole('button', { name: /Student Guide/ }).click();
    await page.getByLabel('Password').fill('WrongPassword');
    await page.getByRole('button', { name: 'Log in' }).click();
    await expect(page.getByText('invalid email or password')).toBeVisible();
  });
  test('guide dashboard, mock wallet top-up, leads, and CRM are reachable', async ({ page }) => {
    await loginGuide(page);
    await expect(page.getByText('Credits', { exact: true })).toBeVisible();

    await page.goto('/guide/dashboard?tab=wallet');
    await page.getByLabel('Credits').fill('100');
    await page.getByRole('button', { name: 'Add credits' }).click();
    await expect(page.getByText('Internal mock gateway credit top-up')).toBeVisible();

    await page.goto('/guide/dashboard?tab=leads');
    await expect(page.getByRole('heading', { name: 'Available leads' })).toBeVisible();
    const acquire = page.getByRole('button', { name: /Acquire for/ }).first();
    if (await acquire.isVisible()) await acquire.click();

    await page.goto('/guide/dashboard?tab=crm');
    await expect(page.getByText(/CRM is empty|Profile access granted|Read-only enrollment view/).first()).toBeVisible();
  });

  test('student credit wallet and application payment handback are reachable', async ({ page, context }) => {
    await context.clearCookies();
    await loginStudent(page);
    await page.goto('/guides');
    await expect(page.getByText('Guidance credits')).toBeVisible();
    await page.getByRole('button', { name: 'Mock top-up' }).click();

    await page.goto('/applications');
    const handback = page.getByRole('button', { name: 'Review & pay application fee' });
    if (await handback.isVisible()) {
      await handback.click();
      await expect(page.getByRole('heading', { name: 'Pay Now' })).toBeVisible();
      await expect(page.getByText('Payment Sandbox — No Real Money')).toBeVisible();
    }
  });
});
