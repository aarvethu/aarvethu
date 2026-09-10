 import { defineConfig, devices } from '@playwright/test';
 
 const PORT = process.env.PORT || '3001';
 
 export default defineConfig({
   testDir: './tests/e2e',
   fullyParallel: false,
   workers: 1,
   timeout: 180000,
   expect: { timeout: 20000 },
   retries: 0,
   reporter: [['list']],
   use: {
     baseURL: `http://localhost:${PORT}`,
     trace: 'retain-on-failure',
     screenshot: 'only-on-failure',
     actionTimeout: 60000,
     navigationTimeout: 60000,
     // Use the system-installed Google Chrome (Playwright launches it directly,
     // avoiding a browser download from cdn.playwright.dev).
     channel: 'chrome',
   },
   projects: [
     {
       name: 'chromium',
       use: { ...devices['Desktop Chrome'] },
     },
   ],
 });

(End of file - total 29 lines)