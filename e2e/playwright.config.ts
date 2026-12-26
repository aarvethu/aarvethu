import { defineConfig } from '@playwright/test';
import * as path from 'path';

const ROOT = path.resolve(__dirname, '..');

export const APP_URL = process.env.E2E_APP_URL || 'http://127.0.0.1:3000';
export const API_URL = process.env.E2E_API_URL || 'http://127.0.0.1:8080';
export const RZPMOCK_URL = process.env.E2E_RZPMOCK_URL || 'http://127.0.0.1:8089';

export default defineConfig({
  testDir: path.join(ROOT, 'e2e', 'clips'),
  outputDir: path.join(ROOT, 'e2e', 'test-results'),
  timeout: 5 * 60 * 1000,
  expect: { timeout: 15_000 },
  fullyParallel: false,
  workers: 1,
  retries: 0,
  reporter: [['line']],
  use: {
    baseURL: APP_URL,
    video: { dir: path.join(ROOT, 'e2e', '.video-tmp') },
    viewport: { width: 1280, height: 720 },
    trace: 'retain-on-failure',
  },
  metadata: {
    apiUrl: API_URL,
    rzpmockUrl: RZPMOCK_URL,
  },
});
