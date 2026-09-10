 // tests/e2e/auth.spec.ts — Batch 1 auth + role gating verification.
 import { test, expect, Page } from '@playwright/test';
 import { login, gotoLogin, DEMO } from './helpers';
 
 test('student can log in and lands on the dashboard', async ({ page }) => {
   await gotoLogin(page);
   await login(page, DEMO.student.email, DEMO.student.password);
   // Student home (homeMap.student) is /dashboard.
   await expect(page).toHaveURL(/\/dashboard/);
   await expect(page.getByText('Aditi Sharma')).toBeVisible();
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
   await login(page, DEMO.student.email, DEMO.student.password);
   await page.getByTitle('Log out').click();
   await expect(page).toHaveURL('/');
   await expect(page.getByRole('button', { name: 'Log in' })).toBeVisible();
 });

(End of file - total 36 lines)