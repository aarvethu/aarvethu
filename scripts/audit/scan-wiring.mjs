#!/usr/bin/env node
// scan-wiring.mjs — deterministic frontend wiring inventory + drift report.
// Parses routes, portal tabs, tx() call sites/actions, services exports, handlers,
// native selects, duplicated rules, swallowed errors. Writes audit-out/wiring-inventory.json.
import { mkdirSync, readFileSync, readdirSync, statSync, writeFileSync } from 'node:fs';
import { dirname, join, relative, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..', '..');
const OUT = join(ROOT, 'audit-out');
mkdirSync(OUT, { recursive: true });

function walk(dir, filter, acc = []) {
  let entries;
  try { entries = readdirSync(dir); } catch { return acc; }
  for (const name of entries) {
    if (name === 'node_modules' || name === '.next') continue;
    const full = join(dir, name);
    const st = statSync(full);
    if (st.isDirectory()) walk(full, filter, acc);
    else if (filter(full)) acc.push(full);
  }
  return acc;
}
const rel = (f) => relative(ROOT, f).replaceAll('\\', '/');

const appFiles = walk(join(ROOT, 'client/web/src/app'), (f) => f.endsWith('.tsx'));
const srcFiles = walk(join(ROOT, 'client/web/src'), (f) => /\.(ts|tsx)$/.test(f));
const goFiles = walk(join(ROOT, 'server/internal'), (f) => f.endsWith('.go'));

const routes = appFiles
  .filter((f) => f.endsWith('/page.tsx'))
  .map((f) => {
    const r = rel(f).replace(/^client\/web\/src\/app/, '').replace(/\/page\.tsx$/, '').replace(/\(site\)/, '').replace(/\(portals\)/, '');
    const parts = r.split('/').filter(Boolean);
    const segs = parts.map((p) => (p.startsWith('[') && p.endsWith(']') ? ':param' : p));
    return { file: rel(f), route: '/' + segs.join('/'), surface: rel(f).includes('(site)') ? 'site' : rel(f).includes('(portals)') ? 'portals' : 'other', excluded_college: rel(f).endsWith('college/[[...rest]]/page.tsx') };
  });

const tabs = [];
for (const portal of ['student', 'guide', 'admin', 'support']) {
  const f = join(ROOT, `client/web/src/screens/portal-${portal}.tsx`);
  let src = '';
  try { src = readFileSync(f, 'utf8'); } catch { continue; }
  const block = src.match(/const SECTIONS: Record<string, ComponentType> = \{([\s\S]*?)\n\};/);
  if (!block) continue;
  for (const m of block[1].matchAll(/(?:"([a-z0-9-]+)"|([a-z0-9-]+))\s*:/g)) {
    tabs.push({ portal, tab: m[1] ?? m[2], file: rel(f) });
  }
}

const txSites = [];
const txActions = new Set();
for (const f of srcFiles) {
  const src = readFileSync(f, 'utf8');
  const lines = src.split('\n');
  lines.forEach((line, i) => {
    if (!/\btx\(/.test(line)) return;
    for (const m of line.matchAll(/action:\s*(?:([A-Za-z0-9_]+)\s*\?\s*)?"([^"]+)"(?:\s*:\s*"([^"]+)")?/g)) {
      txActions.add(m[2]);
      if (m[3]) txActions.add(m[3]);
    }
    for (const m of line.matchAll(/action:\s*`([^`]+)`/g)) txActions.add(m[1]);
    if (/action:\s*[A-Za-z_]/.test(line) && !/"([^"]+)"/.test(line)) {
      // helper wrappers receive the action as a parameter: record as dynamic
    }
    txSites.push({ file: rel(f), line: i + 1, action: (line.match(/action:\s*(?:"([^"]+)"|`([^`]+)`|\()/) || [])[1] || 'dynamic/conditional' });
  });
}

// tx helper call sites that pass literal action names as first string arg
for (const f of srcFiles.filter((x) => /screens\/(student|guide|admin|ops|common|public)/.test(x) || x.endsWith('guide-colleges.tsx'))) {
  const src = readFileSync(f, 'utf8');
  for (const m of src.matchAll(/\b(?:upd|up|ev|upd\(|move|set)\([^\n]{0,120}?"([a-z]+\.[a-z_.]+)"/g)) {
    if (/^[a-z]+\.[a-z_.]+$/.test(m[1])) txActions.add(m[1]);
  }
}

const indexSrc = readFileSync(join(ROOT, 'client/web/src/services/index.ts'), 'utf8');
const exportLines = indexSrc.split('\n').filter((l) => /^export /.test(l));
const directExports = [];
for (const l of exportLines) {
  const star = l.match(/export \* from ["']([^"']+)["']/);
  const named = l.match(/export\s*\{([^}]+)\}/);
  if (star) directExports.push({ kind: 're-export-all', from: star[1] });
  else if (named) directExports.push({ kind: 'named', names: named[1].split(',').map((s) => s.trim()) });
  else {
    const name = l.match(/export\s+(?:const|type|function|class)\s+([A-Za-z0-9_]+)/);
    if (name) directExports.push({ kind: 'symbol', name: name[1] });
  }
}

let handlers = { onClick: 0, onSubmit: 0, onChange: 0 };
let nativeSelectFiles = [];
let swallowCount = 0;
for (const f of srcFiles) {
  const src = readFileSync(f, 'utf8');
  handlers.onClick += (src.match(/\bonClick=/g) || []).length;
  handlers.onSubmit += (src.match(/\bonSubmit=/g) || []).length;
  handlers.onChange += (src.match(/\bonChange=/g) || []).length;
  if (/<select\b/.test(src)) nativeSelectFiles.push(rel(f));
  swallowCount += (src.match(/\.catch\(\(\)\s*=>\s*(?:\[\]|null|\{\}|empty)\s*\)/g) || []).length;
}

const ignoredExec = [];
for (const f of goFiles.filter((x) => !x.endsWith('_test.go'))) {
  const src = readFileSync(f, 'utf8');
  src.split('\n').forEach((line, i) => {
    if (/_,\s*_\s*=\s*.*\.Exec\(/.test(line)) ignoredExec.push({ file: rel(f), line: i + 1, code: line.trim().slice(0, 160) });
  });
}

const rules = readFileSync(join(ROOT, 'client/web/src/domain/rules.ts'), 'utf8');
const mapping = readFileSync(join(ROOT, 'client/web/src/services/local/mapping-actions.ts'), 'utf8');
const ruleConstants = [...rules.matchAll(/export const ([A-Z_]+)\s*=\s*([^;]+);/g)].map((m) => ({ name: m[1], value: m[2].trim() }));
const mappingGuards = [...mapping.matchAll(/no\("([A-Z_]+)"\)/g)].map((m) => m[1]);

const drift = [];
if (routes.length !== 39) drift.push(`routes: expected 39 baseline, got ${routes.length}`);
if (tabs.length !== 83) drift.push(`portal tabs: expected 83 baseline, got ${tabs.length}`);
if (handlers.onClick + handlers.onSubmit + handlers.onChange !== 792) drift.push(`handler attributes: expected 792 baseline, got ${handlers.onClick + handlers.onSubmit + handlers.onChange}`);
if (txSites.length < 100) drift.push(`tx() call sites: baseline claimed 121, got ${txSites.length}`);
if (swallowCount !== 0) drift.push(`swallowed .catch(() => empty): baseline claimed role-slices swallows, got ${swallowCount} in current tree`);
for (const missing of ['client/web/src/services/http/http-store.ts', 'client/web/src/services/http/role-slices.ts']) {
  try { statSync(join(ROOT, missing)); } catch { drift.push(`baseline file missing at HEAD: ${missing}`); }
}

const inventory = {
  generated_at: new Date().toISOString(),
  counts: {
    routes_total: routes.length,
    routes_in_scope: routes.filter((r) => !r.excluded_college).length,
    routes_site: routes.filter((r) => r.surface === 'site').length,
    routes_portals: routes.filter((r) => r.surface === 'portals').length,
    portal_tabs: tabs.length,
    portal_tabs_by_portal: tabs.reduce((a, t) => { a[t.portal] = (a[t.portal] ?? 0) + 1; return a; }, {}),
    tx_call_sites: txSites.length,
    tx_distinct_actions: txActions.size,
    handler_attributes: handlers,
    native_select_files: nativeSelectFiles.length,
    swallowed_empty_catches: swallowCount,
    ignored_go_exec_errors: ignoredExec.length,
  },
  drift_vs_baseline: drift,
  routes,
  tabs,
  tx_actions: [...txActions].sort(),
  tx_sites: txSites,
  direct_exports: directExports,
  native_select_files: nativeSelectFiles,
  ignored_go_exec_errors: ignoredExec,
  rule_constants: ruleConstants,
  mapping_guards: mappingGuards,
};
writeFileSync(join(OUT, 'wiring-inventory.json'), JSON.stringify(inventory, null, 1));
console.log(`scan-wiring: routes=${routes.length} tabs=${tabs.length} tx=${txSites.length} actions=${txActions.size} handlers=${handlers.onClick + handlers.onSubmit + handlers.onChange} selects=${nativeSelectFiles.length} ignoredExec=${ignoredExec.length}`);
for (const d of drift) console.log('  DRIFT: ' + d);
