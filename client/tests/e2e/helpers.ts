 // tests/e2e/helpers.ts — shared helpers for AARVETHU E2E specs.
 import { Page, expect } from '@playwright/test';
 
 export const DEMO = {
   student: { email: 'student@demo.aarvethu.com', password: 'Demo@123', name: 'Aditi Sharma' },
   college: { email: 'admin@demo.college.com', password: 'Demo@123' },
   support: { email: 'support@aarvethu.com', password: 'Demo@123' },
   superadmin: { email: 'superadmin@aarvethu.com', password: 'SuperAdmin@123' },
 };
 
/**
 * Log in via the dedicated /login page (user-directed migration of the old
 * LoginModal overlay — see src/app/login/page.tsx header).
 * Fill email/password, submit, then wait for the session to resolve and the
 * post-login role redirect to happen (away from /login).
 */
export async function login(page: Page, email: string, password: string) {
  await page.goto('/login');
  await page.waitForLoadState('domcontentloaded');
  await page.getByPlaceholder('you@example.com').fill(email);
  await page.getByPlaceholder('••••••••').fill(password);
  await page.getByRole('button', { name: 'Log in', exact: true }).click();
  // Session resolves → the login page redirects to the role home.
  await expect(page).not.toHaveURL(/\/login/, { timeout: 20000 });
}
 
 /** Navigate to the landing page and wait for it to load. */
 export async function gotoLogin(page: Page) {
   await page.goto('/');
   await page.waitForLoadState('domcontentloaded');
 }
