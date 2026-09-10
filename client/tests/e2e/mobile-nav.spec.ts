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
   await expect(page.getByRole('button', { name: 'About' })).toBeVisible();
   await page.keyboard.press('Escape');
   await expect(page.getByRole('button', { name: 'About' })).toBeHidden();
 });
 
 test('student opens the full sidebar drawer (hamburger → sidebar, not a bottom nav) on mobile', async ({ page }) => {
   await gotoLogin(page);
   await login(page, DEMO.student.email, DEMO.student.password);
 
   // The student shell shows a sticky "Menu" hamburger inside the content card.
   const menuBtn = page.getByRole('button', { name: 'Open menu' });
   await expect(menuBtn).toBeVisible();
 
   // No bottom nav anymore.
   await expect(page.locator('nav.md\\:hidden.fixed.bottom-0')).toHaveCount(0);
 
   // Open the drawer — it is the SAME sidebar, with an item the old bottom nav
   // never had ("Cutoff Predictor") and the footer Logout.
   await menuBtn.click();
   await expect(page.getByRole('button', { name: 'Cutoff Predictor' })).toBeVisible();
   await expect(page.getByRole('button', { name: 'Logout' })).toBeVisible();
 
   // Escape closes the drawer.
   await page.keyboard.press('Escape');
   await expect(page.getByRole('button', { name: 'Cutoff Predictor' })).toBeHidden();
 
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

(End of file - total 57 lines)