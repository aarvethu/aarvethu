#!/usr/bin/env node
/*
 * Guard against the corrupted-.next failure mode: running `next build` while a
 * `next dev` server is live shares client/.next and overwrites the dev server's
 * on-demand, unhashed chunks with hashed production files — the dev server then
 * serves HTML referencing chunk names that no longer exist → 404s on
 * main-app.js / app-pages-internals.js / app/layout.js / app/page.js /
 * css/app/layout.css and the React app never boots.
 *
 * This runs before `dev` and `build` (via the predev/prebuild npm hooks) and
 * clears the stale build cache so each mode recompiles from a clean slate.
 */
const fs = require('fs');
const path = require('path');

const nextDir = path.join(__dirname, '..', '.next');

if (fs.existsSync(nextDir)) {
  fs.rmSync(nextDir, { recursive: true, force: true });
  console.log('clean-next: removed stale .next build cache');
} else {
  console.log('clean-next: no .next cache to clear');
}
