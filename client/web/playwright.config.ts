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
      {
        name: 'mobile-360',
        use: { ...devices['Desktop Chrome'], viewport: { width: 360, height: 740 } },
      },
      {
        name: 'mobile-390',
        use: { ...devices['Desktop Chrome'], viewport: { width: 390, height: 844 } },
      },
      {
        name: 'mobile-430',
        use: { ...devices['Desktop Chrome'], viewport: { width: 430, height: 932 } },
      },
      {
        name: 'tablet-768',
        use: { ...devices['Desktop Chrome'], viewport: { width: 768, height: 1024 } },
      },
    ],
 });
