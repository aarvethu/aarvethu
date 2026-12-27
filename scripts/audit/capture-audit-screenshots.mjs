#!/usr/bin/env node
// capture-audit-screenshots.mjs — read-only Playwright audit sweep (1440x900 + 390x844).
// Requires a running Next.js app (dev or start) and Playwright installed (e2e/node_modules or
// client/web/node_modules). Set AUDIT_BASE_URL (default http://localhost:3000) to reuse a server,
// otherwise the script starts `next dev` with NEXT_PUBLIC_CONTENT_AUDIT=true and stops it after.
// Writes audit-out/screenshots/ and audit-out/screenshot-manifest.json.
import { spawn } from 'node:child_process';
import { mkdirSync, statSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..', '..');
const WEB = join(ROOT, 'client', 'web');
const SHOTS = join(ROOT, 'audit-out', 'screenshots');
mkdirSync(SHOTS, { recursive: true });

async function loadPlaywright() {
  for (const base of [join(ROOT, 'e2e'), WEB]) {
    try { return createRequire(join(base, 'package.json'))('playwright'); } catch { /* next */ }
  }
  try { return createRequire(join(WEB, 'package.json'))('@playwright/test'); } catch { /* ignore */ }
  console.error('capture-audit-screenshots: Playwright not installed. Install it where the audit runs (e.g. e2e/node_modules); this script installs nothing.');
  process.exit(1);
}

const PUBLIC_ROUTES = ['/', '/colleges', '/compare', '/nila', '/fees', '/about', '/how-it-works', '/faqs', '/login', '/verify-mobile'];
const PORTAL_ROUTES = ['/student/home', '/student/applications', '/student/dates', '/student/schemes', '/student/guidelines', '/student/nila', '/student/passport', '/guide/colleges', '/support/mapping-requests', '/admin/site-pages', '/admin/nila', '/admin/pricing', '/admin/trust', '/admin/colleges', '/admin/releases'];
const VIEWPORTS = [{ name: 'desktop', width: 1440, height: 900 }, { name: 'mobile', width: 390, height: 844 }];

const base = process.env.AUDIT_BASE_URL || 'http://localhost:3000';
let child = null;
if (!process.env.AUDIT_BASE_URL) {
  child = spawn('npx', ['next', 'dev', '-p', '3000'], { cwd: WEB, env: { ...process.env, NEXT_PUBLIC_CONTENT_AUDIT: 'true' }, stdio: 'inherit' });
  const deadline = Date.now() + 120_000;
  for (;;) {
    try { const r = await fetch(base); if (r.status < 500) break; } catch { /* wait */ }
    if (Date.now() > deadline) { child.kill('SIGTERM'); console.error('capture: dev server did not start'); process.exit(1); }
    await new Promise((r) => setTimeout(r, 1500));
  }
}

const { chromium } = await loadPlaywright();
const browser = await chromium.launch();
const manifest = { generated_at: new Date().toISOString(), base_url: base, captures: [] };
try {
  for (const vp of VIEWPORTS) {
    const ctx = await browser.newContext({ viewport: { width: vp.width, height: vp.height } });
    const page = await ctx.newPage();
    for (const route of [...PUBLIC_ROUTES, ...PORTAL_ROUTES]) {
      const label = PUBLIC_ROUTES.includes(route) ? 'LIVE_HTTP_CAPTURE' : 'LOCAL_SEED_CAPTURE';
      const slug = (route === '/' ? 'home' : route.replace(/^\//, '').replaceAll('/', '-')) + '-' + vp.name + '.png';
      const target = join(SHOTS, slug);
      let status = null;
      try {
        const res = await page.goto(base + route, { waitUntil: 'networkidle', timeout: 45_000 });
        status = res ? res.status() : null;
        await page.screenshot({ path: target, fullPage: false });
      } catch (e) {
        manifest.captures.push({ route, viewport: vp, file: null, http_status: status, label, error: String(e.message || e) });
        continue;
      }
      manifest.captures.push({ route, viewport: vp, file: `audit-out/screenshots/${slug}`, bytes: statSync(target).size, http_status: status, label });
    }
    await ctx.close();
  }
} finally {
  await browser.close();
  if (child) child.kill('SIGTERM');
}
writeFileSync(join(ROOT, 'audit-out', 'screenshot-manifest.json'), JSON.stringify(manifest, null, 1));
console.log(`capture-audit-screenshots: ${manifest.captures.length} captures → audit-out/screenshots/`);
