// tests/e2e/responsive.spec.ts — mobile-responsive verification (mobile plan §5).
// Asserts that every key route has NO unintended page-level horizontal overflow
// at phone/tablet widths, and that core navigation modes still work. Runs across
// the viewport projects declared in playwright.config.ts (360/390/430/768/desktop).
import { test, expect, Page } from '@playwright/test';
import { login, assertNoHorizontalOverflow, DEMO } from './helpers';

// Public / landing routes — no auth needed.
const PUBLIC_ROUTES = ['/', '/login', '/search', '/compare', '/cutoff-predictor'];

// Student-shell routes — require a logged-in student.
const STUDENT_ROUTES = ['/dashboard', '/profile', '/applications', '/saved-colleges'];

test.describe('no unintended horizontal overflow', () => {
  for (const route of PUBLIC_ROUTES) {
    test(`public route ${route}`, async ({ page }) => {
      await page.goto(route);
      await page.waitForLoadState('domcontentloaded');
      // Give client data (colleges/stats) a beat to render.
      await page.waitForTimeout(1200);
      await assertNoHorizontalOverflow(page, { allowCompare: route === '/compare' });
    });
  }
});

test.describe('student routes (no unintended horizontal overflow)', () => {
  test.beforeEach(async ({ page }) => {
    await login(page, DEMO.student.email, DEMO.student.password);
  });

  for (const route of STUDENT_ROUTES) {
    test(`student route ${route}`, async ({ page }) => {
      await page.goto(route);
      await page.waitForLoadState('domcontentloaded');
      await page.waitForTimeout(1200);
      await assertNoHorizontalOverflow(page);
    });
  }

  test('college profile /colleges/:id', async ({ page }) => {
    // Use the first result from search to get a real college id.
    await page.goto('/search');
    await page.waitForLoadState('domcontentloaded');
    const card = page.locator('a, button', { hasText: 'View Details' }).first();
    // Fall back to a direct navigation to a plausible id if no card is clickable.
    const href = await page.evaluate(() => {
      const el = document.querySelector('a[href*="/colleges/"], button');
      return el?.getAttribute('href') || null;
    });
    const target = href || '/colleges/1';
    await page.goto(target.startsWith('/') ? target : `/${target}`);
    await page.waitForLoadState('domcontentloaded');
    await page.waitForTimeout(1500);
    await assertNoHorizontalOverflow(page);
  });
});

test.describe('mobile navigation modes still work', () => {
  test('logged-out drawer opens and Escape closes', async ({ page }) => {
    // The hamburger drawer is a <md control; skip on desktop/tablet projects.
    const width = page.viewportSize()?.width ?? 0;
    test.skip(width >= 768, 'drawer is a mobile-only control');
    await page.goto('/');
    const menuBtn = page.getByRole('button', { name: 'Open menu' });
    await expect(menuBtn).toBeVisible();
    await menuBtn.click();
    await expect(page.getByRole('navigation').getByRole('button', { name: 'About' })).toBeVisible();
    await page.keyboard.press('Escape');
    await expect(page.getByRole('navigation').getByRole('button', { name: 'About' })).toHaveCount(0);
  });

  test('?tab= deep link navigation on student profile', async ({ page }) => {
    await login(page, DEMO.student.email, DEMO.student.password);
    await page.goto('/profile?tab=academic');
    await page.waitForLoadState('domcontentloaded');
    // No page-level overflow after deep-link navigation.
    await assertNoHorizontalOverflow(page);
  });
});
