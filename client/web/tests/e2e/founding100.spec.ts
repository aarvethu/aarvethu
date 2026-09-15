// tests/e2e/founding100.spec.ts — Founding 100+ Partners campaign (deviation §6.1m).
// Verifies the landing page shows the campaign banner above Popular Colleges, the
// two partner rails contain exactly 2 learning + 4 career placeholder tiles, all
// six WebP assets load without console errors, the landing/header/footer CTAs
// route to /partner/founding100, and the founding route renders the shared
// registration form with required-field validation.
import { test, expect, Page } from '@playwright/test';

/** Navigate to the landing page and collect any console/page errors. */
async function gotoLanding(page: Page) {
  const errors: string[] = [];
  page.on('console', (msg) => {
    if (msg.type() === 'error') errors.push(msg.text());
  });
  page.on('pageerror', (err) => errors.push(String(err)));
  await page.goto('/');
  await page.waitForLoadState('domcontentloaded');
  return errors;
}

test('landing shows Founding 100+ above Popular Colleges', async ({ page }) => {
  await page.goto('/');
  await page.waitForLoadState('domcontentloaded');

  const banner = page.getByRole('heading', { name: /Be among the first 100\+ institutions/ });
  await expect(banner).toBeVisible();

  // The banner sits ABOVE Popular Colleges in the DOM.
  const bannerBox = await banner.boundingBox();
  const popular = page.getByRole('heading', { name: 'Popular Colleges' });
  await expect(popular).toBeVisible();
  const popularBox = await popular.boundingBox();
  expect(bannerBox!.y).toBeLessThan(popularBox!.y);
});

test('landing contains exactly 2 learning and 4 career partner tiles', async ({ page }) => {
  await page.goto('/');
  await page.waitForLoadState('domcontentloaded');

  // Learning rail — 2 tiles.
  const learningRail = page.getByRole('heading', { name: 'Learning Partners' });
  await expect(learningRail).toBeVisible();
  const learningImgs = page.locator('img[alt^="Learning Partner"]');
  await expect(learningImgs).toHaveCount(2);

  // Career rail — 4 tiles.
  const careerRail = page.getByRole('heading', { name: 'Career Partners' });
  await expect(careerRail).toBeVisible();
  const careerImgs = page.locator('img[alt^="Career Partner"]');
  await expect(careerImgs).toHaveCount(4);

  // The old Why-Choose section is gone.
  await expect(page.getByRole('heading', { name: 'Why Choose AARVETHU?' })).toHaveCount(0);
});

test('landing CTA navigates to /partner/founding100', async ({ page }) => {
  await page.goto('/');
  await page.waitForLoadState('domcontentloaded');
  await page.getByRole('button', { name: 'Partner With Us' }).first().click();
  await expect(page).toHaveURL(/\/partner\/founding100/);
  await expect(page.getByRole('heading', { name: /first 100\+ institutions/ })).toBeVisible();
});

test('header and footer show Founding 100+ and navigate to the same route', async ({ page }) => {
  await page.goto('/');
  await page.waitForLoadState('domcontentloaded');

  // Header CTA.
  await page.getByRole('button', { name: 'Founding 100+' }).first().click();
  await expect(page).toHaveURL(/\/partner\/founding100/);
  await page.goBack();
  await page.waitForLoadState('domcontentloaded');

  // Footer link.
  await page.getByRole('button', { name: 'Founding 100+', exact: true }).last().click();
  await expect(page).toHaveURL(/\/partner\/founding100/);
});

test('founding route renders the registration form with required-field validation', async ({ page }) => {
  await page.goto('/partner/founding100');
  await page.waitForLoadState('domcontentloaded');

  // The shared registration form renders.
  await expect(page.getByRole('heading', { name: 'Institution details' })).toBeVisible();

  // Temporary-program notice is present.
  await expect(page.getByText('Temporary founding program')).toBeVisible();

  // Submit empty → required-field validation appears (toast).
  await page.getByRole('button', { name: 'Join as a Founding Partner' }).click();
  await expect(page.getByText('Select an institution type.')).toBeVisible({ timeout: 15000 });
});

test('all six founding WebP assets load without console errors', async ({ page }) => {
  const errors = await gotoLanding(page);

  const names = [
    'founding-learning-01.webp',
    'founding-learning-02.webp',
    'founding-career-01.webp',
    'founding-career-02.webp',
    'founding-career-03.webp',
    'founding-career-04.webp',
  ];
  for (const n of names) {
    const resp = await page.request.get(`/images/${n}`);
    expect(resp.status(), n).toBe(200);
    expect(resp.headers()['content-type']).toContain('image/webp');
  }

  const assetErrors = errors.filter((e) => /founding-(learning|career)/.test(e));
  expect(assetErrors).toEqual([]);
});
