// tests/e2e/auth.spec.ts — Batch 1 auth + role gating verification.
import { test, expect, Page } from '@playwright/test';
import { login, loginStudentOtp, gotoLogin, DEMO } from './helpers';

test('student can log in via mobile+OTP and lands on the dashboard', async ({ page }) => {
  await gotoLogin(page);
  await loginStudentOtp(page, DEMO.student.mobile, DEMO.student.otp);
  // Student home (homeMap.student) is /dashboard.
  await expect(page).toHaveURL(/\/dashboard/);
  await expect(page.getByText('Aditi Sharma')).toBeVisible();
});

test('student OTP login rejects a wrong OTP', async ({ page }) => {
  await page.goto('/login');
  await page.waitForLoadState('domcontentloaded');
  await page.getByPlaceholder('10-digit mobile').fill(DEMO.student.mobile);
  await page.getByRole('button', { name: 'Send OTP', exact: true }).click();
  await page.getByPlaceholder('Demo OTP: 123456').fill('000000');
  await page.getByRole('button', { name: 'Log in', exact: true }).click();
  await expect(page.getByText('invalid OTP')).toBeVisible({ timeout: 15000 });
  await expect(page).toHaveURL(/\/login/);
});

test('logged-out user is sent to login gate on student-only routes', async ({ page }) => {
  await page.goto('/applications');
  await expect(page.getByText('Please log in to continue')).toBeVisible({ timeout: 15000 });
});

test('college role is redirected to its own home', async ({ page }) => {
  await gotoLogin(page);
  await login(page, DEMO.college.email, DEMO.college.password);
  await expect(page).toHaveURL(/\/college/);
});

test('superadmin role is redirected to its own home', async ({ page }) => {
  await gotoLogin(page);
  await login(page, DEMO.superadmin.email, DEMO.superadmin.password);
  await expect(page).toHaveURL(/\/admin/);
});

test('logout returns to the landing page', async ({ page }) => {
  await gotoLogin(page);
  await loginStudentOtp(page, DEMO.student.mobile, DEMO.student.otp);
  await page.getByRole('button', { name: 'Logout' }).click();
  await expect(page).toHaveURL('/');
  await expect(page.getByRole('button', { name: 'Log in' })).toBeVisible();
});
