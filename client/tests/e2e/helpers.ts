 // tests/e2e/helpers.ts — shared helpers for AARVETHU E2E specs.
 import { Page, expect } from '@playwright/test';
 
 export const DEMO = {
   student: { email: 'student@demo.aarvethu.com', password: 'Demo@123', name: 'Aditi Sharma' },
   college: { email: 'admin@demo.college.com', password: 'Demo@123' },
   support: { email: 'support@aarvethu.com', password: 'Demo@123' },
   superadmin: { email: 'superadmin@aarvethu.com', password: 'SuperAdmin@123' },
 };
 
 /**
  * Log in via the TopBar "Log in" button → LoginModal.
  * Opens the modal, fills the email/password inputs directly, submits,
  * then waits for the session to resolve (TopBar "Log in" disappears).
  */
 export async function login(page: Page, email: string, password: string) {
   await page.getByRole('button', { name: 'Log in', exact: true }).first().click();
   const modal = page.locator('div.fixed.inset-0.z-50');
   await expect(modal).toBeVisible();
   await modal.getByPlaceholder('Email').fill(email);
   await modal.getByPlaceholder('Password').fill(password);
   await modal.getByRole('button', { name: 'Log in', exact: true }).click();
   // Wait for the TopBar login button to disappear (session resolved).
   await expect(page.getByRole('button', { name: 'Log in', exact: true })).toHaveCount(0, {
     timeout: 15000,
   });
 }
 
 /** Navigate to the landing page and wait for it to load. */
 export async function gotoLogin(page: Page) {
   await page.goto('/');
   await page.waitForLoadState('domcontentloaded');
 }

(End of file - total 33 lines)