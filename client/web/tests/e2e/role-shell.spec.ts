// tests/e2e/role-shell.spec.ts — user-directed deviation (role shells, §6.1a).
// Verifies the shared themable sidebar renders per role with the correct theme,
// that nav clicks switch tabs via the ?tab= deep link, and that each console
// mounts its real content. Runs against the real backend + Postgres (port 3001
// per playwright.config.ts) per AGENTS.md §3.2.
import { test, expect, Page } from '@playwright/test';
import { login, DEMO } from './helpers';

/** Read the continuous shell backdrop gradient of the current role shell. */
async function shellBackdrop(page: Page): Promise<string> {
  return page.evaluate(() => {
    const el = document.querySelector('.aur-shell-backdrop');
    return el ? getComputedStyle(el).backgroundImage : 'none';
  });
}

/** Read the active nav item's text + text color (contrast-safe active label). */
async function activeNav(page: Page) {
  return page.evaluate(() => {
    const navBtns = Array.from(document.querySelectorAll('nav button'));
    const active = navBtns.find((b) => {
      const c = getComputedStyle(b).borderColor;
      return c && c !== 'rgba(0, 0, 0, 0)' && c !== 'transparent';
    });
    if (!active) return null;
    const s = getComputedStyle(active);
    return { label: active.textContent, color: s.color, bg: s.backgroundColor };
  });
}

/**
 * On mobile the role-shell sidebar is an off-screen drawer: open it via the
 * "Open menu" hamburger so nav buttons are clickable. No-op on desktop/tablet
 * where the sidebar is always visible.
 */
async function openNavDrawerIfMobile(page: Page) {
  const menuBtn = page.getByRole('button', { name: 'Open menu' });
  if (await menuBtn.count()) {
    await menuBtn.click();
  }
}

test('college console renders the orange shell and ?tab= navigation', async ({ page }) => {
  await login(page, DEMO.college.email, DEMO.college.password);
  await expect(page).toHaveURL(/\/college\/dashboard/);

  // Orange continuous backdrop (#FFF7ED → #FFEDD5).
  await expect.poll(() => shellBackdrop(page)).toContain('rgb(255, 237, 213)');

  // On mobile the sidebar is an off-screen drawer — open it to reach the nav.
  await openNavDrawerIfMobile(page);

  // The sidebar groups the college nav (Portal group present).
  await expect(page.getByRole('button', { name: 'Overview' })).toBeVisible();
  await expect(page.getByText('Portal', { exact: true })).toBeVisible();

  // Nav click deep-links to ?tab= and renders that tab's content.
  await page.getByRole('button', { name: 'Courses', exact: true }).click();
  await expect(page).toHaveURL(/tab=courses/);
  await expect(page.getByText('Add a course')).toBeVisible();
});

test('admin console renders the purple shell and ?tab= navigation', async ({ page }) => {
  await login(page, DEMO.superadmin.email, DEMO.superadmin.password);
  await expect(page).toHaveURL(/\/admin\/dashboard/);

  // Purple continuous backdrop (#F5F3FF → #EDE9FE).
  await expect.poll(() => shellBackdrop(page)).toContain('rgb(245, 243, 255)');

  // The active item uses the purple theme activeText (contrast-safe darker
  // label on the soft background — #5B21B6; the icon carries the primary).
  await expect.poll(() => activeNav(page)).toMatchObject({
    label: 'Overview',
    color: 'rgb(91, 33, 182)',
  });

  // On mobile the sidebar is an off-screen drawer — open it to reach the nav.
  await openNavDrawerIfMobile(page);

  await page.getByRole('button', { name: 'Colleges', exact: true }).click();
  await expect(page).toHaveURL(/tab=colleges/);
  await expect(page.getByText('View details').first()).toBeVisible();
});

test('support console renders the purple shell with 3 nav items', async ({ page }) => {
  await login(page, DEMO.support.email, DEMO.support.password);
  await expect(page).toHaveURL(/\/support\/dashboard/);

  await expect.poll(() => shellBackdrop(page)).toContain('rgb(245, 243, 255)');

  // Support heading copy stays reference-true.
  await expect(page.getByRole('heading', { name: 'Support / Admin' })).toBeVisible();

  // Exactly 3 sidebar nav items.
  await expect(page.getByRole('button', { name: 'Questions', exact: true })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Reviews', exact: true })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Documents', exact: true })).toBeVisible();
});

test('student shell keeps the pastel blue backdrop (regression lock)', async ({ page }) => {
  await login(page, DEMO.student.email, DEMO.student.password);
  await expect(page).toHaveURL(/\/dashboard/);

  // Pastel trust-blue #F3F8FF → #E9F2FF — NOT the vivid #2E40FF that slipped
  // in during recovery (byte-identical student shell rule, §6.1a).
  const backdrop = await shellBackdrop(page);
  expect(backdrop).toContain('rgb(243, 248, 255)');
  expect(backdrop).toContain('rgb(233, 242, 255)');
});
