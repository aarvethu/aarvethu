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
  test('anonymous login page makes no /auth/me or /auth/refresh probe', async ({ page }) => {
    // A first-time visitor has no session, so the login page must not emit the
    // expected-but-noisy anonymous /auth/me 401 (and its follow-on refresh 401).
    // AuthProvider gates session restoration on the readable aarvethu_csrf
    // heuristic; this guards that regression.
    const authProbes: string[] = [];
    const consoleErrors: string[] = [];
    page.on('request', (req) => {
      const url = req.url();
      if (url.includes('/api/auth/me') || url.includes('/api/auth/refresh')) authProbes.push(url);
    });
    page.on('console', (msg) => {
      if (msg.type() !== 'error') return;
      const text = msg.text();
      if (text.includes('auth/me') || text.includes('auth/refresh')) consoleErrors.push(text);
    });

    await page.goto('/login');
    await expect(page.getByRole('button', { name: 'Continue with partner login' })).toBeVisible();

    expect(authProbes).toEqual([]);
    expect(consoleErrors).toEqual([]);
  });

  test('guide logs in on first attempt despite a garbage aarvethu_at cookie', async ({ page }) => {
    const loginStatuses: number[] = [];
    const refreshRequests: string[] = [];
    page.on('response', (res) => {
      if (res.url().includes('/api/auth/login')) loginStatuses.push(res.status());
    });
    page.on('request', (req) => {
      if (req.url().includes('/api/auth/refresh')) refreshRequests.push(req.url());
    });

    await loginGuideWithGarbageCookie(page);

    // First-attempt login succeeds (200), and a stale access cookie must not
    // trigger the refresh-recovery path.
    expect(loginStatuses).toContain(200);
    expect(refreshRequests).toEqual([]);

    // A successful login issues the full cookie set.
    const cookieNames = (await page.context().cookies()).map((c) => c.name);
    expect(cookieNames).toContain('aarvethu_at');
    expect(cookieNames).toContain('aarvethu_rt');
    expect(cookieNames).toContain('aarvethu_csrf');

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
