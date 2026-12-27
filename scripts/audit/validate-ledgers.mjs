#!/usr/bin/env node
// validate-ledgers.mjs — schema + invariant gate for the locked audit ledgers.
import { existsSync, readFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..', '..');
const OUT = join(ROOT, 'audit-out');
const fail = (msg) => { console.error('validate-ledgers FAILED: ' + msg); process.exit(1); };
const load = (name) => { const p = join(OUT, name); if (!existsSync(p)) fail(`missing ${name}`); try { return JSON.parse(readFileSync(p, 'utf8')); } catch (e) { fail(`${name} is not valid JSON: ${e.message}`); } };
const content = load('content-ledger.json');
const wiring = load('wiring-ledger.json');
const infra = load('infra-ledger.json');

const ids = new Map();
const checkEntry = (row, label) => {
  if (!row || typeof row.id !== 'string' || !row.id) fail(`${label} has a row without an id`);
  if (ids.has(row.id)) fail(`duplicate id ${row.id} (${ids.get(row.id)} and ${label})`);
  ids.set(row.id, label);
  if (row.status === 'VERIFIED' && row.verified_by_evaluator !== true) fail(`fake VERIFIED without evaluator: ${row.id}`);
  if (row.verified_by_evaluator === true && row.status !== 'VERIFIED') fail(`verified_by_evaluator true but status ${row.status}: ${row.id}`);
};
if (!Array.isArray(content.entries)) fail('content-ledger.entries must be an array');
if (!Array.isArray(infra.entries)) fail('infra-ledger.entries must be an array');
content.entries.forEach((r) => checkEntry(r, 'content'));
infra.entries.forEach((r) => checkEntry(r, 'infra'));
const reqContent = ['bucket','gap_type','current_source_files','route_or_portal','sample_text','target_store','owner_role','requires_audit_log','cache_tag','existing_go_route','existing_admin_ui','priority','status','human_approved','notes'];
for (const r of content.entries.filter((x) => x.bucket !== 'STATIC_UI')) for (const f of reqContent) if (!(f in r)) fail(`content ${r.id} missing field ${f}`);
if (content.entries.filter((r) => r.bucket === 'STATIC_UI').length === 0 && !content.static_ui_summary) fail('content ledger has no STATIC_UI summary');

const txMap = new Map();
const reqGroup = ['frontend_file','go_route','db_tables','audit_log_required','double_submit_guard','validation_rules','error_codes','wave','status','verified_by_evaluator'];
if (!Array.isArray(wiring.tx_action_groups)) fail('wiring-ledger.tx_action_groups must be an array');
wiring.tx_action_groups.forEach((g, gi) => {
  for (const f of reqGroup) if (!(f in g)) fail(`tx_action_groups[${gi}] missing ${f}`);
  if (!Array.isArray(g.actions) || g.actions.length === 0) fail(`tx_action_groups[${gi}] has no actions`);
  if (g.status === 'VERIFIED' && g.verified_by_evaluator !== true) fail(`tx group ${gi} fake VERIFIED`);
  for (const a of g.actions) { if (txMap.has(a)) fail(`duplicate tx action ${a}`); txMap.set(a, g); }
});
if ((wiring.meta?.tx_actions_expected ?? 0) > txMap.size) fail(`wiring ledger covers ${txMap.size} tx actions, expected ${wiring.meta.tx_actions_expected}`);

const tabKeys = new Set();
if (!Array.isArray(wiring.portal_tab_groups) || wiring.portal_tab_groups.length === 0) fail('wiring ledger has no portal_tab_groups');
for (const g of wiring.portal_tab_groups) {
  if (!g.portal || !g.frontend_file || !Array.isArray(g.tabs)) fail(`portal_tab_group ${g.portal ?? '?'} malformed`);
  if (g.status === 'VERIFIED' && g.verified_by_evaluator !== true) fail(`tab group ${g.portal} fake VERIFIED`);
  for (const t of g.tabs) {
    if (!t.tab || !t.status) fail(`tab ${g.portal}/${t.tab ?? '?'} missing status`);
    if (t.status === 'VERIFIED' && t.verified_by_evaluator !== true) fail(`tab ${g.portal}/${t.tab} fake VERIFIED`);
    const k = g.portal + '/' + t.tab; if (tabKeys.has(k)) fail('duplicate tab ' + k); tabKeys.add(k);
  }
}
if (!Array.isArray(wiring.routes)) fail('wiring ledger has no routes array');
for (const r of wiring.routes) { if (!r.route || !r.file || !r.status) fail('route entry missing fields'); if (r.status === 'VERIFIED' && r.verified_by_evaluator !== true) fail('fake VERIFIED route ' + r.route); }
if (!Array.isArray(wiring.entries) || wiring.entries.length === 0) fail('wiring ledger entries missing');
for (const r of wiring.entries) checkEntry(r, 'wiring');
if (!wiring.entries.some((e) => e.kind === 'direct_export')) fail('wiring ledger has no direct_export entries');
if (!wiring.entries.some((e) => e.kind === 'cross_role_flow')) fail('wiring ledger has no cross_role_flow entries');

const invPath = join(OUT, 'wiring-inventory.json');
if (existsSync(invPath)) {
  const inv = JSON.parse(readFileSync(invPath, 'utf8'));
  for (const a of inv.tx_actions ?? []) if (!txMap.has(a)) fail(`wiring ledger missing tx action from inventory: ${a}`);
  for (const r of inv.routes ?? []) if (!wiring.routes.some((x) => x.route === r.route)) fail(`wiring ledger missing route ${r.route}`);
  for (const t of inv.tabs ?? []) if (!tabKeys.has(t.portal + '/' + t.tab)) fail(`wiring ledger missing tab ${t.portal}/${t.tab}`);
  for (const e of inv.direct_exports ?? []) if (e.names) for (const n of e.names) if (!wiring.entries.some((x) => x.kind === 'direct_export' && (x.name === n || (x.symbols ?? []).includes(n)))) fail(`wiring ledger missing export ${n}`);
}
console.log(`validate-ledgers OK: ${content.entries.length} content, ${txMap.size} tx actions, ${tabKeys.size} portal tabs, ${wiring.routes.length} routes, ${wiring.entries.length} wiring entries, ${infra.entries.length} infra`);
