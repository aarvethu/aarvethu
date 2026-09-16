 // tests/e2e/mobile-nav.spec.ts — UI-refactor Phase B/D verification.
 // Verifies the mobile shell (hamburger drawer + bottom nav) and the /search
 // mobile filter sheet render correctly at a 360px viewport.
 import { test, expect } from '@playwright/test';
 import { login, gotoLogin, DEMO } from './helpers';
 
 test.use({ viewport: { width: 360, height: 740 } });
 
 test('logged-out landing page exposes the mobile hamburger + drawer', async ({ page }) => {
   await gotoLogin(page);
   const menuBtn = page.getByRole('button', { name: 'Open menu' });
   await expect(menuBtn).toBeVisible();
  await menuBtn.click();
  // Drawer contains logged-out nav links (About / Partner With Us).
  const drawerAbout = page.getByRole('navigation').getByRole('button', { name: 'About' });
  await expect(drawerAbout).toBeVisible();
  await page.keyboard.press('Escape');
  // MobileNav unmounts on close — the About button disappears entirely.
  await expect(drawerAbout).toHaveCount(0);
 });
 
test('student has a bottom tab bar AND the full sidebar drawer on mobile (§6.1o)', async ({ page }) => {
  await gotoLogin(page);
  await login(page, DEMO.student.email, DEMO.student.password);

  // The student shell shows a sticky "Menu" hamburger inside the content card.
  const menuBtn = page.getByRole('button', { name: 'Open menu' });
  await expect(menuBtn).toBeVisible();

  // The bottom tab bar (aria-label="Primary") holds the 5 primary destinations.
  const bar = page.getByRole('navigation', { name: 'Primary' });
  await expect(bar).toBeVisible();
  for (const label of ['Home', 'Search', 'Compare', 'Applications', 'Profile']) {
    await expect(bar.getByRole('button', { name: label })).toBeVisible();
  }

  // Open the drawer — it is the SAME sidebar, with the secondary items the
  // bottom bar never had ("Cutoff Predictor", "Saved Colleges", "Guidelines")
  // and the footer Logout — nothing is lost.
  await menuBtn.click();
  await expect(page.getByRole('button', { name: 'Cutoff Predictor' })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Logout' })).toBeVisible();

  // Escape closes the drawer: the single aside slides off-screen (transform
  // drawer — the element stays mounted, so assert its position instead of
  // Playwright visibility) and the backdrop disappears.
  const asideBox = () =>
    page.getByRole('button', { name: 'Cutoff Predictor' }).evaluate((el) => {
      const aside = el.closest('aside');
      return aside ? aside.getBoundingClientRect().left : 0;
    });
  await page.keyboard.press('Escape');
  await expect.poll(asideBox).toBeLessThan(0);
  await expect(page.getByRole('button', { name: 'Close navigation drawer' })).toHaveCount(0);
 
   // Search page filter sheet.
   await page.goto('/search');
   const filtersBtn = page.getByRole('button', { name: /Filters/ }).first();
   await expect(filtersBtn).toBeVisible();
   await filtersBtn.click();
   await expect(page.getByRole('button', { name: /Apply/i })).toBeVisible();
 });
 
test('search inputs render white on the page background (search-bar fix)', async ({ page }) => {
  await gotoLogin(page);
  // Landing hero search pill — the reported "mingles with bg" spot.
  const heroInput = page.locator('input[placeholder*="Search colleges"]');
  await expect(heroInput).toBeVisible();
  const pill = heroInput.locator('..'); // the white pill container
  const pillBg = await pill.evaluate((el) => getComputedStyle(el).backgroundColor);
  expect(pillBg).not.toBe('rgb(236, 239, 244)'); // old #ECEFF4 page bg — inputs must differ
});

test('every /search filter input is a white surface distinct from the page bg', async ({ page }) => {
  await gotoLogin(page);
  await login(page, DEMO.student.email, DEMO.student.password);
  await page.goto('/search');
  await page.waitForLoadState('domcontentloaded');

  // Page background must differ from every input/select surface.
  const pageBg = await page.evaluate(() => getComputedStyle(document.body).backgroundColor);
  expect(pageBg).toBe('rgb(249, 250, 251)'); // #F9FAFB

  // At 360px the inline desktop row is hidden — the mobile inputs live in the
  // FilterSheet. Open it and assert against those (same TInput/TSelect components).
  const filtersBtn = page.getByRole('button', { name: /Filters/ }).first();
  await filtersBtn.click();

  const controls = page.locator('.aur-input:visible');
  const count = await controls.count();
  expect(count).toBeGreaterThan(0);
  for (let i = 0; i < count; i++) {
    const bg = await controls.nth(i).evaluate((el) => getComputedStyle(el).backgroundColor);
    expect(bg).toBe('rgb(255, 255, 255)'); // #FFFFFF surface — never the page bg
  }

  // Focus ring: trust-blue on the first visible control. The ring has a 120ms
  // transition — settle before reading the computed style.
  const first = controls.first();
  await first.click();
  await page.waitForTimeout(300);
  const shadow = await first.evaluate((el) => getComputedStyle(el).boxShadow);
  expect(shadow).toContain('rgba(0, 82, 204'); // trust #0052CC ring
  const borderColor = await first.evaluate((el) => getComputedStyle(el).borderColor);
  expect(borderColor).toBe('rgb(0, 82, 204)');
});
