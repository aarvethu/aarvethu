// tests/e2e/landing-responsive.spec.ts — §6.1n landing responsive layout pin.
// Verifies the mobile/tablet fixes described in doc/client-web-architecture.md
// §6.1n while pinning the desktop hero to its exact §6.1c aspect-ratio box.
// Runs across the viewport projects declared in playwright.config.ts
// (360/390/430/768/desktop). It asserts LAYOUT ONLY — no data dependence — so
// it stays green without the Go backend (the rails may render EmptyState).
import { test, expect } from '@playwright/test';
import { gotoLogin } from './helpers';

// The white search pill is the input's 3rd ancestor (input → flex row →
// flex-col wrapper → pill). Find it by climbing until a white surface with a
// large border-radius is reached, so the assertion reads the actual pill.
function pillRadius(page: import('@playwright/test').Page): Promise<number> {
  return page
    .locator('input[placeholder*="Search colleges"]')
    .evaluate((input) => {
      let el = input as HTMLElement | null;
      for (let i = 0; i < 5 && el; i++) {
        el = el.parentElement;
        if (el) {
          const bg = getComputedStyle(el).backgroundColor;
          if (bg === 'rgb(255, 255, 255)') {
            return parseFloat(getComputedStyle(el).borderRadius);
          }
        }
      }
      return 0;
    });
}

test.describe('landing hero responsive layout (§6.1n)', () => {
  test('desktop: hero keeps its exact §6.1c aspect-ratio box + stadium pill', async ({ page }) => {
    const width = page.viewportSize()?.width ?? 0;
    test.skip(width < 1024, 'desktop-only assertion');

    await gotoLogin(page);

    // Hero box ~ 1983/1100 ratio (the section fills the max-w-7xl centered row).
    const hero = page.locator('section.landing-hero');
    await expect(hero).toBeVisible();
    const ratio = await hero.evaluate((el) => {
      const r = el.getBoundingClientRect();
      return r.width / r.height;
    });
    // 1983/1100 ≈ 1.803 — allow a small tolerance.
    expect(Math.abs(ratio - 1.803)).toBeLessThanOrEqual(0.07);

    // Search pill stays a stadium (border-radius ≈ 9999px) on desktop.
    const radius = await pillRadius(page);
    expect(radius).toBeGreaterThan(9000);
  });

  test('mobile: hero grows with content (no clipping) and search pill is rounded', async ({ page }) => {
    const width = page.viewportSize()?.width ?? 0;
    test.skip(width >= 768, 'phone-only assertion');

    await gotoLogin(page);

    // Hero bottom must sit well below the fold (~500px) — proves it no longer
    // clips its stacked content at the fixed aspect-ratio height.
    const hero = page.locator('section.landing-hero');
    await expect(hero).toBeVisible();
    const heroBottom = await hero.evaluate((el) => el.getBoundingClientRect().bottom);
    expect(heroBottom).toBeGreaterThan(500);

    // The stacked search pill must NOT be a huge balloon (radius < 32px).
    const radius = await pillRadius(page);
    expect(radius).toBeLessThan(32);
  });

  test('tablet: hero still grows and keeps the stadium pill', async ({ page }) => {
    const width = page.viewportSize()?.width ?? 0;
    test.skip(width < 768 || width >= 1024, 'tablet-only assertion');

    await gotoLogin(page);

    const hero = page.locator('section.landing-hero');
    await expect(hero).toBeVisible();
    const heroBottom = await hero.evaluate((el) => el.getBoundingClientRect().bottom);
    expect(heroBottom).toBeGreaterThan(480);

    // At >= 768px the pill returns to the stadium radius.
    const radius = await pillRadius(page);
    expect(radius).toBeGreaterThan(9000);
  });
});

test.describe('landing partner tiles + rail arrows (§6.1n)', () => {
  test('mobile: partner tile is a viewport-sized card with a peek; arrows hidden', async ({ page }) => {
    const width = page.viewportSize()?.width ?? 0;
    test.skip(width >= 768, 'mobile-only assertion');

    await gotoLogin(page);

    // Learning partner tile — first one visible; width ≈ 85vw, capped.
    const tile = page.locator('img[alt="Learning Partner A"]').locator('..').locator('..');
    await expect(tile).toBeVisible();
    const tileWidth = await tile.evaluate((el) => el.getBoundingClientRect().width);
    expect(tileWidth).toBeLessThanOrEqual(width * 0.86);

    // Floating rail arrows are a mouse affordance — hidden on touch.
    await expect(page.getByRole('button', { name: 'Scroll left' })).toHaveCount(0);
    await expect(page.getByRole('button', { name: 'Scroll right' })).toHaveCount(0);
  });

  test('tablet+: partner tile resolves to 420px and arrows are shown when rails have data', async ({ page }) => {
    const width = page.viewportSize()?.width ?? 0;
    test.skip(width < 768, 'tablet/desktop-only assertion');

    await gotoLogin(page);

    const tile = page.locator('img[alt="Learning Partner A"]').locator('..').locator('..');
    await expect(tile).toBeVisible();
    const tileWidth = await tile.evaluate((el) => el.getBoundingClientRect().width);
    expect(Math.abs(tileWidth - 420)).toBeLessThanOrEqual(1);

    // Arrows only render when a rail has data (backend-dependent), so assert the
    // CONTACT is right: any rendered "Scroll left/right" button must be visible
    // (not display:none) at >= 768px. When no backend data exists they are
    // simply absent — the mobile test asserts they never show below md.
    const arrows = page.getByRole('button', { name: /^Scroll (left|right)$/ });
    const count = await arrows.count();
    for (let i = 0; i < count; i++) {
      await expect(arrows.nth(i)).toBeVisible();
    }
  });
});

test.describe('landing regression (§6.1n)', () => {
  test('"Open menu" and the hero search input remain visible on mobile', async ({ page }) => {
    const width = page.viewportSize()?.width ?? 0;
    test.skip(width >= 768, 'mobile-only regression');

    await gotoLogin(page);
    await expect(page.getByRole('button', { name: 'Open menu' })).toBeVisible();
    await expect(page.locator('input[placeholder*="Search colleges"]')).toBeVisible();
  });
});
