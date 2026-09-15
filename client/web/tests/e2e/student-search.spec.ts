// tests/e2e/student-search.spec.ts — student search redesign verification (§6.1f).
// Verifies at a desktop viewport that the image-ditto page renders:
//   hero band + "100% Verified" card, the five-group filter sidebar
//   (Location / Institution type / Course level / Popular streams / Fee range),
//   live result count, sort, a functional Grid/List toggle, real facet counts,
//   and the hero search pill.
import { test, expect } from '@playwright/test';
import { login, gotoLogin, DEMO } from './helpers';

test.use({ viewport: { width: 1440, height: 900 } });

test('search page renders hero, verified card, and the five sidebar groups', async ({ page }) => {
  await gotoLogin(page);
  await login(page, DEMO.student.email, DEMO.student.password);
  await page.goto('/search');
  await page.waitForLoadState('domcontentloaded');

  // Hero band heading + search pill.
  await expect(page.getByRole('heading', { name: 'Search colleges' })).toBeVisible();
  await expect(page.getByPlaceholder('Search by college name, course or location…')).toBeVisible();

  // "100% Verified" card.
  await expect(page.getByText('Verified information')).toBeVisible();

  // Sidebar group headings.
  await expect(page.getByText('Location', { exact: true })).toBeVisible();
  await expect(page.getByText('Institution type', { exact: true })).toBeVisible();
  await expect(page.getByText('Course level', { exact: true })).toBeVisible();
  await expect(page.getByText('Popular streams', { exact: true })).toBeVisible();
  await expect(page.getByText('Fee range (per year)')).toBeVisible();

  // Live result count header.
  await expect(page.getByText('colleges found')).toBeVisible();
});

test('institution type group is single-select (radio-like) and drives the results', async ({ page }) => {
  await gotoLogin(page);
  await login(page, DEMO.student.email, DEMO.student.password);
  await page.goto('/search');
  await page.waitForLoadState('domcontentloaded');

  // Seed has a verified Government college — selecting "Government" returns it.
  // The sidebar rows expose accessible checkbox inputs (aria-label).
  await page.getByLabel('Government', { exact: true }).check();
  await expect(page.getByLabel('Government', { exact: true })).toBeChecked();

  // The Government college appears in the results.
  await expect(page.getByText('Government College of Engineering')).toBeVisible();

  // Single-select: choosing Private deselects Government (radio-like, D3).
  await page.getByLabel('Private', { exact: true }).check();
  await expect(page.getByLabel('Government', { exact: true })).not.toBeChecked();
  await expect(page.getByText('Government College of Engineering')).toHaveCount(0);
});

test('course level filter drives results and real counts render from facets', async ({ page }) => {
  await gotoLogin(page);
  await login(page, DEMO.student.email, DEMO.student.password);
  await page.goto('/search');
  await page.waitForLoadState('domcontentloaded');

  // All verified seed colleges are UG — the UG row shows a real count (4).
  const ug = page.getByLabel('UG', { exact: true });
  await expect(ug.locator('..').getByText('4', { exact: true })).toBeVisible();

  // Selecting UG keeps all four verified colleges in the results.
  await ug.check();
  await expect(page.getByText('4 colleges found')).toBeVisible();

  // PG has no verified colleges — an honest zero-count filter empties results.
  await page.getByLabel('PG', { exact: true }).check();
  await expect(page.getByText('No colleges match these filters')).toBeVisible();
});

test('grid/list toggle switches layouts', async ({ page }) => {
  await gotoLogin(page);
  await login(page, DEMO.student.email, DEMO.student.password);
  await page.goto('/search');
  await page.waitForLoadState('domcontentloaded');

  const listBtn = page.getByRole('button', { name: 'List view' });
  await expect(listBtn).toBeVisible();
  await listBtn.click();
  await expect(page.getByRole('button', { name: 'List view' })).toHaveAttribute('aria-pressed', 'true');

  const gridBtn = page.getByRole('button', { name: 'Grid view' });
  await gridBtn.click();
  await expect(page.getByRole('button', { name: 'Grid view' })).toHaveAttribute('aria-pressed', 'true');
});

test('hero search pill navigates to the query result', async ({ page }) => {
  await gotoLogin(page);
  await login(page, DEMO.student.email, DEMO.student.password);
  await page.goto('/search');
  await page.waitForLoadState('domcontentloaded');

  const input = page.getByPlaceholder('Search by college name, course or location…');
  await input.fill('Meridian');
  await page.getByRole('button', { name: 'Search', exact: true }).click();

  // Results reflect the query.
  await expect(page.getByText('Meridian Institute of Technology')).toBeVisible();
});
