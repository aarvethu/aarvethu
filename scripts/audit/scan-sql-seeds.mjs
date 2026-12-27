#!/usr/bin/env node
// scan-sql-seeds.mjs — deterministic SQL seed / table / route / audit-log inventory.
// Read-only over server/migrations, server/internal and server/cmd/seeddev.
// Writes audit-out/sql-seed-inventory.json.
import { mkdirSync, readdirSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import { dirname, join, relative, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..', '..');
const OUT = join(ROOT, 'audit-out');
mkdirSync(OUT, { recursive: true });

function walk(dir, filter, acc = []) {
  let entries;
  try { entries = readdirSync(dir); } catch { return acc; }
  for (const name of entries) {
    if (name === 'node_modules' || name === '.next' || name === 'vendor') continue;
    const full = join(dir, name);
    const st = statSync(full);
    if (st.isDirectory()) walk(full, filter, acc);
    else if (filter(full)) acc.push(full);
  }
  return acc;
}

const migrations = walk(join(ROOT, 'server/migrations'), (f) => f.endsWith('.sql')).sort();
const goFiles = [
  ...walk(join(ROOT, 'server/internal'), (f) => f.endsWith('.go')),
  ...walk(join(ROOT, 'server/cmd/seeddev'), (f) => f.endsWith('.go')),
];
const frontendFiles = [
  ...walk(join(ROOT, 'client/web/src/screens'), (f) => f.endsWith('.tsx')),
  ...walk(join(ROOT, 'client/web/src/features'), (f) => f.endsWith('.tsx') || f.endsWith('.ts')),
  ...walk(join(ROOT, 'client/web/src/app'), (f) => f.endsWith('.tsx')),
];

const tables = new Map();
const upsert = (table) => {
  if (!tables.has(table)) tables.set(table, { table_or_key: table, migration_files: new Set(), has_seed_rows: false, go_get_routes: new Set(), go_write_routes: new Set(), writes_audit_log: false, admin_ui_screen: null, support_ui_screen: null, editability_status: 'INTERNAL_RUNTIME_ONLY' });
  return tables.get(table);
};

let auditLogInserts = 0;
for (const file of migrations) {
  const rel = relative(ROOT, file).replaceAll('\\', '/');
  const src = readFileSync(file, 'utf8');
  for (const m of src.matchAll(/CREATE\s+TABLE(?:\s+IF\s+NOT\s+EXISTS)?\s+([a-z_]+)\.([a-z_]+)/gi)) {
    upsert(`${m[1]}.${m[2]}`).migration_files.add(rel);
  }
  for (const m of src.matchAll(/INSERT\s+INTO\s+([a-z_]+)\.([a-z_]+)/gi)) {
    const t = upsert(`${m[1]}.${m[2]}`);
    t.has_seed_rows = true;
    t.migration_files.add(rel);
  }
  if (/INSERT\s+INTO\s+(?:system\.)?audit_logs/i.test(src)) auditLogInserts++;
}

const routeRe = /\.(Get|Post|Put|Patch|Delete)\("([^"]+)"/g;
const goRoutes = [];
let goWritesAudit = 0;
for (const file of goFiles) {
  const rel = relative(ROOT, file).replaceAll('\\', '/');
  const src = readFileSync(file, 'utf8');
  if (/audit_logs/i.test(src) && /(INSERT\s+INTO|insertAudit|audit_logs\()/i.test(src)) goWritesAudit++;
  for (const m of src.matchAll(routeRe)) {
    const method = m[1].toUpperCase();
    const path = m[2];
    goRoutes.push({ method, path, file: rel });
    // best-effort table linkage by snake_case words in path
    const parts = path.split('/').filter(Boolean).map((p) => p.replace(/[{}:*]/g, ''));
    const guess = parts.find((p) => tables.has(p) || tables.has(`catalog.${p}`) || tables.has(`system.${p}`) || tables.has(`crm.${p}`));
    if (guess) {
      const key = tables.has(guess) ? guess : tables.has(`catalog.${guess}`) ? `catalog.${guess}` : tables.has(`system.${guess}`) ? `system.${guess}` : `crm.${guess}`;
      const t = upsert(key);
      (method === 'GET' ? t.go_get_routes : t.go_write_routes).add(`${method} /api/${path}`);
      if (/audit_logs/i.test(src)) t.writes_audit_log = true;
    }
  }
}

const adminUiText = frontendFiles.filter((f) => /portal-admin|screens\/admin|screens\/ops|features\/admin/.test(f)).map((f) => readFileSync(f, 'utf8')).join('\n');
const supportUiText = frontendFiles.filter((f) => /portal-support|screens\/ops|features\/support/.test(f)).map((f) => readFileSync(f, 'utf8')).join('\n');

for (const [key, t] of tables) {
  const bare = key.split('.')[1] ?? key;
  if (new RegExp(`\\b${bare}\\b`).test(adminUiText)) t.admin_ui_screen = 'admin';
  if (new RegExp(`\\b${bare}\\b`).test(supportUiText)) t.support_ui_screen = 'support';
  if (t.go_write_routes.size > 0 && (t.admin_ui_screen || t.support_ui_screen)) t.editability_status = 'FULL_ADMIN_UI';
  else if (t.go_write_routes.size > 0) t.editability_status = 'API_ONLY_NO_ADMIN_UI';
  else if (t.has_seed_rows) t.editability_status_for_seeded = 'SEEDED_NO_API_NO_UI';
  if (t.go_write_routes.size === 0 && t.has_seed_rows) t.editability_status = 'SEEDED_NO_API_NO_UI';
  t.migration_files = [...t.migration_files].sort();
  t.go_get_routes = [...t.go_get_routes];
  t.go_write_routes = [...t.go_write_routes];
}

const rows = [...tables.values()].sort((a, b) => a.table_or_key.localeCompare(b.table_or_key));
const seededNoUi = rows.filter((r) => r.editability_status === 'SEEDED_NO_API_NO_UI');
writeFileSync(join(OUT, 'sql-seed-inventory.json'), JSON.stringify({
  generated_at: new Date().toISOString(),
  migrations_scanned: migrations.length,
  go_files_scanned: goFiles.length,
  go_routes: goRoutes,
  audit_log_insert_sites: auditLogInserts + goWritesAudit,
  counts_by_status: rows.reduce((acc, r) => { acc[r.editability_status] = (acc[r.editability_status] ?? 0) + 1; return acc; }, {}),
  seeded_no_admin_ui_count: seededNoUi.length,
  tables: rows,
}, null, 1));
console.log(`scan-sql-seeds: ${migrations.length} migrations, ${rows.length} tables, ${seededNoUi.length} DB-seeded tables with no Admin/Support API+UI`);
