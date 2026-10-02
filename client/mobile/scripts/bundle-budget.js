#!/usr/bin/env node
/**
 * W0 guardrail: measure the Release JS bundle and report it, so every later
 * phase can prove it did not regress size. Enforcement is opt-in via
 * MOBILE_BUNDLE_BUDGET_KB so a default run records a baseline without gating.
 */
const {execFileSync} = require('child_process');
const fs = require('fs');
const os = require('os');
const path = require('path');

const root = path.resolve(__dirname, '..');
const outDir = fs.mkdtempSync(path.join(os.tmpdir(), 'aarvethu-bundle-'));
const bundle = path.join(outDir, 'index.android.bundle');

execFileSync('node', [path.join(root, 'node_modules/react-native/cli.js'), 'bundle',
  '--platform', 'android', '--dev', 'false', '--entry-file', 'index.js',
  '--bundle-output', bundle, '--assets-dest', outDir], {cwd: root, stdio: 'inherit'});

const bytes = fs.statSync(bundle).size;
const kilobytes = Math.round(bytes / 1024);
console.log(`mobile release JS bundle: ${kilobytes} KB (${bytes} bytes)`);

const budget = Number(process.env.MOBILE_BUNDLE_BUDGET_KB || 0);
if (budget > 0 && kilobytes > budget) {
  console.error(`Bundle budget exceeded: ${kilobytes} KB > ${budget} KB`);
  process.exit(1);
}
if (budget > 0) {
  console.log(`within budget of ${budget} KB`);
}
