#!/usr/bin/env node
// Zero-dependency Spec-Driven Flow validator (docs/flows + docs/decisions).
// Usage:
//   node scripts/check-flows.mjs
//   node scripts/check-flows.mjs --impact <path[,path...]>...
//   node scripts/check-flows.mjs --git-diff
//   node scripts/check-flows.mjs --unmapped
// Exit codes: 0 clean (warnings allowed), 1 validation errors.

import { existsSync, readFileSync, readdirSync, statSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const FLOWS_DIR = path.join(ROOT, 'docs', 'flows');
const DECISIONS_DIR = path.join(ROOT, 'docs', 'decisions');
const MIGRATIONS_DIR = path.join(ROOT, 'server', 'migrations');

const REQUIRED_META = [
  'flow_id', 'domain', 'tier', 'status', 'coverage', 'mismatch',
  'roles', 'entities', 'statuses_events', 'source_globs', 'tests', 'adrs',
  'last_verified', 'verify',
];
const REQUIRED_SECTIONS = [
  'Trigger', 'Actors and permissions', 'Preconditions', 'Main path',
  'Edge cases and refusals', 'Data and side effects', 'Verification',
  'Out of scope / not permission for',
];
const ROOT_FLOW_FILES = new Set(['README.md', 'INDEX.md', 'TRACEABILITY.md', '_TEMPLATE.md']);
const PLACEHOLDERS = /^(?:—|-|–|n\/a|na|none|tbd|todo|fixme|\.\.\.|…|pending)$/i;

// Source roots audited by --unmapped and used to expand source_globs.
const SOURCE_ROOTS = ['server/internal', 'client/web/src', 'client/mobile/src', 'shared'];
const SOURCE_EXTS = new Set(['.go', '.ts', '.tsx']);

// Explicit, printed exclusions for --unmapped (must stay in sync with the report).
const UNMAPPED_EXCLUSIONS = [
  { label: 'tests', test: (p) => /_test\.go$/.test(p) || /\.(test|spec)\.(ts|tsx)$/.test(p) || p.includes('/e2e/') },
  { label: 'generated code', test: (p) => /\.gen\.(ts|tsx|go)$/.test(p) || p === 'client/mobile/src/lib/config.ts' || p === 'client/mobile/src/lib/activeTransport.ts' || p === 'shared/contracts/gateway-contracts.ts' },
  { label: 'build artifacts', test: (p) => p.includes('/node_modules/') || p.includes('/dist/') || p.includes('/build/') || p.includes('/.next/') },
  { label: 'vendor', test: (p) => p.includes('/vendor/') },
  { label: 'migrations', test: (p) => p.startsWith('server/migrations/') },
  {
    label: 'infrastructure / tooling',
    test: (p) => /^server\/(cmd|internal\/(platform|e2e|simulation|router|integration))\//.test(p),
  },
  {
    label: 'pure UI primitives / icons / styling',
    test: (p) => /^client\/web\/src\/(components\/(ui|editorial|marketing|landing)\/|assets\/)/.test(p)
      || p === 'client/web/src/lib/category-icons.tsx'
      || /^client\/web\/src\/lib\/(tokens|toast-context|ui-context|utils|use-spotlight)\.(ts|tsx)$/.test(p)
      || /^client\/(mobile|web)\/src\/.*\.(css|svg|png|webp)$/.test(p)
      || /^client\/mobile\/src\/(components\/ui|assets|native|data|lib\/transports)\//.test(p),
  },
];

const errors = [];
const warnings = [];

function toPosix(p) { return String(p).replace(/\\/g, '/'); }
function rel(p) { return toPosix(path.relative(ROOT, p)); }
function exists(relPath) { return existsSync(path.join(ROOT, toPosix(relPath))); }

function walkFiles(dir, filter = () => true) {
  const out = [];
  if (!existsSync(dir)) return out;
  for (const name of readdirSync(dir).sort()) {
    if (name === '.git' || name === 'node_modules' || name === '.next' || name === 'dist' || name === 'build') continue;
    const full = path.join(dir, name);
    const st = statSync(full);
    if (st.isDirectory()) out.push(...walkFiles(full, filter));
    else if (filter(full)) out.push(full);
  }
  return out;
}

function walkMd(dir) { return walkFiles(dir, (f) => f.endsWith('.md')); }

// ---------- frontmatter parsing (quote-aware) ----------

function stripComment(s) {
  let q = null;
  for (let i = 0; i < s.length; i++) {
    const c = s[i];
    if (q) {
      if (c === q) q = null;
      continue;
    }
    if (c === '"' || c === "'") { q = c; continue; }
    if (c === '#' && (i === 0 || /\s/.test(s[i - 1]))) return s.slice(0, i).trimEnd();
  }
  return s.trimEnd();
}

function unquote(s) {
  const t = s.trim();
  if (t.length >= 2 && ((t[0] === '"' && t.endsWith('"')) || (t[0] === "'" && t.endsWith("'")))) {
    return t.slice(1, -1);
  }
  return t;
}

function splitInlineList(inner) {
  const out = [];
  let cur = '';
  let q = null;
  for (let i = 0; i < inner.length; i++) {
    const c = inner[i];
    if (q) {
      cur += c;
      if (c === q) q = null;
      continue;
    }
    if (c === '"' || c === "'") { q = c; cur += c; continue; }
    if (c === ',') { out.push(cur); cur = ''; continue; }
    cur += c;
  }
  if (cur.trim() !== '') out.push(cur);
  return out.map((x) => unquote(stripComment(x.trim()))).filter((x) => x !== '');
}

function parseScalar(raw) {
  const s = stripComment(raw).trim();
  if (s === '') return '';
  if (s.startsWith('[') && s.endsWith(']')) return splitInlineList(s.slice(1, -1));
  if (s === 'null' || s === '~') return null;
  if (s === 'true') return true;
  if (s === 'false') return false;
  return unquote(s);
}

function parseFrontmatter(rawSrc) {
  const src = rawSrc.replace(/\r\n/g, '\n');
  const m = src.match(/^---\n([\s\S]*?)\n---(?:\n|$)/);
  if (!m) return { meta: {}, body: src };
  const meta = {};
  let currentList = null;
  for (const line of m[1].split('\n')) {
    if (!line.trim() || line.trim().startsWith('#')) continue;
    const listMatch = line.match(/^\s*-\s+(.*)$/);
    if (listMatch && currentList) {
      const v = parseScalar(listMatch[1]);
      if (v !== '' && v !== null) meta[currentList].push(v);
      continue;
    }
    currentList = null;
    const kv = line.match(/^([A-Za-z0-9_]+):\s*(.*)$/);
    if (!kv) continue;
    const [, key, raw] = kv;
    const cleaned = stripComment(raw).trim();
    if (cleaned === '') {
      meta[key] = [];
      currentList = key;
    } else {
      meta[key] = parseScalar(raw);
    }
  }
  const body = src.slice(m[0].length);
  return { meta, body };
}

function sectionsOf(body) {
  const sections = {};
  let current = null;
  for (const line of body.split('\n')) {
    const h = line.match(/^##\s+(.+?)\s*$/);
    if (h) {
      current = h[1];
      sections[current] = [];
    } else if (current) {
      sections[current].push(line);
    }
  }
  return sections;
}

function nonEmptySection(lines) {
  return (lines || []).some((l) => {
    const t = l.trim();
    if (t === '' || /^<!--.*-->$/.test(t)) return false;
    if (PLACEHOLDERS.test(t)) return false;
    return true;
  });
}

// ---------- schema + source corpus ----------

function loadSchemaEntities() {
  const set = new Set();
  if (!existsSync(MIGRATIONS_DIR)) return set;
  for (const name of readdirSync(MIGRATIONS_DIR).filter((n) => n.endsWith('.sql')).sort()) {
    const src = readFileSync(path.join(MIGRATIONS_DIR, name), 'utf8');
    const re = /CREATE\s+(?:UNLOGGED\s+)?(?:TABLE|VIEW|MATERIALIZED\s+VIEW)\s+(?:IF\s+NOT\s+EXISTS\s+)?([A-Za-z_][A-Za-z0-9_]*\.[A-Za-z_][A-Za-z0-9_]*)/gi;
    for (const m of src.matchAll(re)) set.add(m[1].toLowerCase());
  }
  return set;
}

let _repoFiles = null;
function repoSourceFiles() {
  if (_repoFiles) return _repoFiles;
  const files = [];
  const skipTop = new Set(['.git', 'node_modules', 'graphify-out', '.opencode', '.claude', '.agents', '.planning', 'docs', 'reference', 'scripts']);
  for (const name of readdirSync(ROOT).sort()) {
    if (skipTop.has(name)) continue;
    const full = path.join(ROOT, name);
    if (!statSync(full).isDirectory()) continue;
    for (const f of walkFiles(full)) {
      const r = rel(f);
      if (r.startsWith('client/updatedwebui/') || r.includes('/node_modules/') || r.startsWith('client/mobile/android/') || r.startsWith('client/mobile/ios/')) continue;
      if (!SOURCE_EXTS.has(path.extname(r)) && !r.endsWith('.sql')) continue;
      files.push(r);
    }
  }
  _repoFiles = [...new Set(files)].sort();
  return _repoFiles;
}

let _corpus = null;
function codeCorpus() {
  if (_corpus !== null) return _corpus;
  const parts = [];
  for (const f of repoSourceFiles()) {
    if (f.startsWith('server/migrations/')) continue;
    try {
      const st = statSync(path.join(ROOT, f));
      if (st.size > 2_000_000) continue;
      parts.push(readFileSync(path.join(ROOT, f), 'utf8'));
    } catch { /* skip unreadable */ }
  }
  for (const name of existsSync(MIGRATIONS_DIR) ? readdirSync(MIGRATIONS_DIR) : []) {
    if (!name.endsWith('.sql')) continue;
    parts.push(readFileSync(path.join(MIGRATIONS_DIR, name), 'utf8'));
  }
  _corpus = parts.join('\n');
  return _corpus;
}

function globToRegExp(glob) {
  let re = '';
  for (let i = 0; i < glob.length; i++) {
    const c = glob[i];
    if (c === '*') {
      if (glob[i + 1] === '*') {
        i++;
        if (glob[i + 1] === '/') {
          i++;
          re += '(?:.*/)?';
        } else {
          re += '.*';
        }
      } else {
        re += '[^/]*';
      }
    } else if (c === '?') {
      re += '[^/]';
    } else if ('\\^$.|+()[]{}'.includes(c)) {
      re += '\\' + c;
    } else {
      re += c;
    }
  }
  return new RegExp('^' + re + '$');
}

function hasGlob(s) { return /[*?[\]{}]/.test(s); }

function expandGlob(pattern) {
  const p = toPosix(pattern).replace(/^\.\//, '');
  const re = globToRegExp(p);
  return repoSourceFiles().filter((f) => re.test(f));
}

function expandSourceGlob(entry) {
  const p = toPosix(entry).replace(/^\.\//, '').replace(/\/+$/, '');
  if (hasGlob(p)) return expandGlob(p);
  if (exists(p)) {
    const st = statSync(path.join(ROOT, p));
    if (st.isDirectory()) {
      return repoSourceFiles().filter((f) => f.startsWith(p + '/'));
    }
    return [p];
  }
  return [];
}

function loadFlows() {
  const flows = [];
  for (const full of walkMd(FLOWS_DIR)) {
    const relFromFlows = rel(full).replace(/^docs\/flows\//, '');
    if (ROOT_FLOW_FILES.has(relFromFlows)) continue;
    const src = readFileSync(full, 'utf8');
    const flow = { full, rel: rel(full), relFromFlows, src, ...parseFrontmatter(src) };
    flow.matchedFiles = new Set();
    const globs = Array.isArray(flow.meta.source_globs) ? flow.meta.source_globs : [];
    for (const g of globs) {
      if (typeof g === 'string' && g.trim()) {
        for (const f of expandSourceGlob(g)) flow.matchedFiles.add(f);
      }
    }
    flows.push(flow);
  }
  return flows;
}

// ---------- validation ----------

const ENTITY_RE = /^[a-z_][a-z0-9_]*\.[a-z_][a-z0-9_]*$/;
const TOKEN_RE = /^[A-Za-z][A-Za-z0-9_]*(?:[.:/-][A-Za-z0-9_]+)*$/;

function checkPathList(flow, field, schema) {
  const raw = flow.meta[field];
  if (raw === undefined) return [];
  if (!Array.isArray(raw)) {
    errors.push(`${flow.rel}: ${field} must be a list`);
    return [];
  }
  const ok = [];
  for (const p of raw) {
    if (typeof p !== 'string' || !p.trim()) {
      errors.push(`${flow.rel}: ${field} contains a non-string or empty entry`);
      continue;
    }
    const posix = toPosix(p.trim()).replace(/^\.\//, '');
    if (!exists(posix)) {
      errors.push(`${flow.rel}: ${field} path does not exist: ${posix}`);
      continue;
    }
    if (field === 'entities' && schema && !schema.has(posix.toLowerCase())) {
      errors.push(`${flow.rel}: entity does not exist in server/migrations schema: ${posix}`);
    }
    ok.push(posix);
  }
  return ok;
}

function validateFlows(flows, schema) {
  const ids = new Map();
  const corpus = codeCorpus();
  for (const flow of flows) {
    const { meta, rel: flowPath, relFromFlows } = flow;
    for (const key of REQUIRED_META) {
      if (!(key in meta)) errors.push(`${flowPath}: missing frontmatter field "${key}"`);
    }
    const expectedId = relFromFlows.replace(/\.md$/, '');
    if (meta.flow_id !== expectedId) {
      errors.push(`${flowPath}: flow_id "${meta.flow_id}" must equal path "${expectedId}"`);
    }
    const flowId = String(meta.flow_id || expectedId);
    if (ids.has(flowId)) errors.push(`${flowPath}: duplicate flow_id "${flowId}" (also ${ids.get(flowId)})`);
    ids.set(flowId, flowPath);

    if (meta.domain && flowId.split('/')[0] !== meta.domain) {
      errors.push(`${flowPath}: domain "${meta.domain}" does not match folder "${flowId.split('/')[0]}"`);
    }
    if (!['Draft', 'Active', 'Superseded', 'VERIFIED'].includes(meta.status)) {
      errors.push(`${flowPath}: status must be Draft|Active|Superseded|VERIFIED, got "${meta.status}"`);
    }
    if (!['spine', 'leaf'].includes(meta.tier)) {
      errors.push(`${flowPath}: tier must be spine|leaf, got "${meta.tier}"`);
    }
    if (!['COVERED', 'PARTIAL', 'MISSING_TEST'].includes(meta.coverage)) {
      errors.push(`${flowPath}: coverage must be COVERED|PARTIAL|MISSING_TEST, got "${meta.coverage}"`);
    }
    if (!['none', 'MISMATCH_FOUND'].includes(meta.mismatch)) {
      errors.push(`${flowPath}: mismatch must be none|MISMATCH_FOUND, got "${meta.mismatch}"`);
    }
    if (!Array.isArray(meta.roles) || meta.roles.length === 0) {
      errors.push(`${flowPath}: roles must be a non-empty list`);
    }

    // entities: greppable schema.table identifiers only, verified against migrations.
    const entitiesRaw = Array.isArray(meta.entities) ? meta.entities : [];
    const entities = [];
    for (const e of entitiesRaw) {
      if (typeof e !== 'string' || !ENTITY_RE.test(e)) {
        errors.push(`${flowPath}: entities entry is not a greppable schema.table identifier: "${e}"`);
        continue;
      }
      if (!schema.has(e.toLowerCase())) {
        errors.push(`${flowPath}: entity does not exist in server/migrations schema: ${e}`);
        continue;
      }
      entities.push(e.toLowerCase());
    }
    if (meta.tier === 'spine' && entities.length === 0) {
      errors.push(`${flowPath}: spine flows must list at least one real entity`);
    }

    // statuses_events: exact literals that must exist somewhere in code/migrations.
    const statusRaw = Array.isArray(meta.statuses_events) ? meta.statuses_events : [];
    const statuses = [];
    for (const s of statusRaw) {
      if (typeof s !== 'string' || !TOKEN_RE.test(s)) {
        errors.push(`${flowPath}: statuses_events entry is not a single greppable literal: "${s}"`);
        continue;
      }
      if (!corpus.includes(s)) {
        errors.push(`${flowPath}: statuses_events literal not found in code or migrations: "${s}"`);
        continue;
      }
      statuses.push(s);
    }

    // source_globs: each pattern must match at least one real file.
    const globsRaw = meta.source_globs;
    if (!Array.isArray(globsRaw) || globsRaw.length === 0) {
      errors.push(`${flowPath}: source_globs must be a non-empty list`);
    } else {
      for (const g of globsRaw) {
        if (typeof g !== 'string' || !g.trim()) {
          errors.push(`${flowPath}: source_globs contains a non-string or empty entry`);
          continue;
        }
        if (expandSourceGlob(g).length === 0) {
          errors.push(`${flowPath}: source_globs pattern matches no files: ${g}`);
        }
      }
    }

    const tests = checkPathList(flow, 'tests');
    const adrs = checkPathList(flow, 'adrs');
    checkPathList(flow, 'contracts');
    if (meta.tier === 'spine' && adrs.length === 0) {
      errors.push(`${flowPath}: spine flows must reference at least one ADR`);
    }
    const verifiedish = meta.coverage === 'COVERED' || meta.status === 'VERIFIED';
    if (verifiedish && tests.length === 0) {
      errors.push(`${flowPath}: ${meta.status === 'VERIFIED' ? 'status VERIFIED' : 'coverage COVERED'} requires at least one existing test path`);
    }
    if (meta.coverage === 'PARTIAL' && tests.length === 0) {
      errors.push(`${flowPath}: coverage PARTIAL requires at least one real test path`);
    }
    if (meta.last_verified !== null && meta.last_verified !== undefined) {
      if (!/^\d{4}-\d{2}-\d{2}$/.test(String(meta.last_verified))) {
        errors.push(`${flowPath}: last_verified must be a YYYY-MM-DD date or null`);
      }
      if (tests.length === 0) {
        errors.push(`${flowPath}: last_verified requires a real test path`);
      }
    }
    if (typeof meta.verify !== 'string' || !meta.verify.trim()) {
      errors.push(`${flowPath}: verify must be a non-empty command string`);
    }

    const sections = sectionsOf(flow.body);
    for (const name of REQUIRED_SECTIONS) {
      if (!(name in sections)) errors.push(`${flowPath}: missing section "## ${name}"`);
      else if (!nonEmptySection(sections[name])) errors.push(`${flowPath}: section "## ${name}" is empty or placeholder-only`);
    }
    const verifBody = (sections.Verification || []).join('\n');
    for (const t of tests) {
      if (!verifBody.includes(t)) errors.push(`${flowPath}: Verification section must name test path ${t}`);
    }
    if (meta.verify && !verifBody.includes(meta.verify)) {
      errors.push(`${flowPath}: Verification section must include the exact verify command "${meta.verify}"`);
    }
    const gapsSection = sections['Mismatches and open gaps'];
    if ((meta.mismatch === 'MISMATCH_FOUND' || meta.status === 'MISMATCH_FOUND') && (!gapsSection || !nonEmptySection(gapsSection))) {
      errors.push(`${flowPath}: mismatch MISMATCH_FOUND requires a non-empty "## Mismatches and open gaps" section`);
    }
    if (meta.status === 'MISMATCH_FOUND') {
      // status enum already rejected above; kept for clarity.
    }
    if (meta.coverage === 'COVERED' && meta.last_verified === null) {
      warnings.push(`${flowPath}: coverage COVERED but last_verified is null`);
    }

    const lines = flow.src.trimEnd().split('\n').length;
    if (lines > 300) errors.push(`${flowPath}: ${lines} lines exceeds the 300-line budget`);
    else if (lines > 180) warnings.push(`${flowPath}: ${lines} lines (warn >180, fail >300)`);
    if (meta.tier === 'leaf' && lines > 100) warnings.push(`${flowPath}: leaf stub is ${lines} lines (keep leaf stubs compact, <=100)`);
  }
  return ids;
}

function parseTableRows(src) {
  const rows = [];
  let header = null;
  let firstHeader = null;
  for (const line of src.split('\n')) {
    if (!line.trim().startsWith('|')) { header = null; continue; }
    const cells = line.split('|').slice(1, -1).map((c) => c.trim());
    if (cells.every((c) => /^:?-{2,}:?$/.test(c))) continue;
    if (!header) {
      header = cells;
      if (!firstHeader) firstHeader = cells;
      continue;
    }
    const row = {};
    header.forEach((h, i) => { row[h] = cells[i] ?? ''; });
    rows.push(row);
  }
  return { header: firstHeader, rows };
}

function tokensInCell(cell) {
  return [...String(cell || '').matchAll(/`([^`]+)`/g)].map((m) => m[1]).sort();
}

function sectionBody(src, title) {
  const start = src.search(new RegExp(`^## ${title.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}\\s*$`, 'm'));
  if (start === -1) return null;
  const rest = src.slice(start);
  const next = rest.slice(1).search(/^## /m);
  return next === -1 ? rest : rest.slice(0, next + 1);
}

function checkFeatureInventory(src) {
  const body = sectionBody(src, 'Action Inventory (.feature)');
  if (body === null) {
    warnings.push('docs/flows/INDEX.md: missing "## Action Inventory (.feature)" section');
    return;
  }
  const { rows } = parseTableRows(body);
  const listed = new Set();
  for (const row of rows) {
    const cell = row.Feature || row.Path || row.File || '';
    const m = cell.match(/`([^`]+\.feature)`/);
    if (!m) continue;
    const p = m[1].replace(/^\.\//, '').replace(/^docs\/flows\//, '');
    listed.add(p);
    if (!exists(`docs/flows/${p}`)) {
      errors.push(`docs/flows/INDEX.md: action inventory lists missing feature "${m[1]}"`);
    }
  }
  const features = [];
  const walkFeatures = (dir) => {
    for (const ent of readdirSync(dir, { withFileTypes: true })) {
      if (ent.name.startsWith('.')) continue;
      const full = path.join(dir, ent.name);
      if (ent.isDirectory()) walkFeatures(full);
      else if (ent.name.endsWith('.feature')) features.push(rel(full).replace(/^docs\/flows\//, ''));
    }
  };
  walkFeatures(FLOWS_DIR);
  for (const f of features) {
    if (!listed.has(f)) warnings.push(`docs/flows/INDEX.md: .feature not listed in Action Inventory: ${f}`);
  }
}

function checkIndex(flows) {
  const file = path.join(FLOWS_DIR, 'INDEX.md');
  if (!existsSync(file)) {
    errors.push('docs/flows/INDEX.md: missing flow registry');
    return;
  }
  const src = readFileSync(file, 'utf8');
  const specsBody = sectionBody(src, 'Flow Specs');
  const { header, rows } = parseTableRows(specsBody ?? src);
  checkFeatureInventory(src);
  const needed = ['Flow ID', 'Domain', 'Tier', 'Status', 'Coverage', 'Mismatch', 'Entities', 'Statuses/events', 'Spec'];
  for (const col of needed) {
    if (!header || !header.includes(col)) errors.push(`docs/flows/INDEX.md: missing table column "${col}"`);
  }
  const byId = new Map(flows.map((f) => [String(f.meta.flow_id || f.relFromFlows.replace(/\.md$/, '')), f]));
  const registered = new Set();
  for (const row of rows) {
    const id = (row['Flow ID'] || '').replace(/^`|`$/g, '');
    if (!id) continue;
    registered.add(id);
    const flow = byId.get(id);
    if (!flow) {
      errors.push(`docs/flows/INDEX.md: registered flow "${id}" has no spec file`);
      continue;
    }
    const m = flow.meta;
    const expect = (col, val) => {
      if ((row[col] || '').trim() !== String(val)) errors.push(`docs/flows/INDEX.md: row "${id}" column ${col} is "${row[col]}" but spec has "${val}"`);
    };
    expect('Domain', m.domain);
    expect('Tier', m.tier);
    expect('Status', m.status);
    expect('Coverage', m.coverage);
    expect('Mismatch', m.mismatch);
    const rowEntities = tokensInCell(row.Entities || row.Entities);
    const specEntities = [...(Array.isArray(m.entities) ? m.entities : [])].map((x) => String(x).toLowerCase()).sort();
    if (JSON.stringify(rowEntities) !== JSON.stringify(specEntities)) {
      errors.push(`docs/flows/INDEX.md: row "${id}" entities ${JSON.stringify(rowEntities)} != spec ${JSON.stringify(specEntities)}`);
    }
    const rowStatuses = tokensInCell(row['Statuses/events']);
    const specStatuses = [...(Array.isArray(m.statuses_events) ? m.statuses_events : [])].map(String).sort();
    if (JSON.stringify(rowStatuses) !== JSON.stringify(specStatuses)) {
      errors.push(`docs/flows/INDEX.md: row "${id}" statuses_events ${JSON.stringify(rowStatuses)} != spec ${JSON.stringify(specStatuses)}`);
    }
    const link = (row.Spec || '').match(/\(([^)]+)\)/);
    if (!link || link[1] !== `./${id}.md`) {
      errors.push(`docs/flows/INDEX.md: row "${id}" spec link must be ./${id}.md`);
    }
  }
  for (const id of byId.keys()) {
    if (!registered.has(id)) errors.push(`docs/flows/INDEX.md: flow "${id}" is not registered`);
  }
}

function checkTraceability(flows) {
  const file = path.join(FLOWS_DIR, 'TRACEABILITY.md');
  if (!existsSync(file)) {
    errors.push('docs/flows/TRACEABILITY.md: missing traceability map');
    return;
  }
  const src = readFileSync(file, 'utf8');
  const { rows } = parseTableRows(src);
  const byId = new Map(flows.map((f) => [String(f.meta.flow_id || f.relFromFlows.replace(/\.md$/, '')), f]));
  const seen = new Set();
  for (const row of rows) {
    const id = (row['Flow ID'] || '').replace(/^`|`$/g, '');
    if (!id) continue;
    seen.add(id);
    const flow = byId.get(id);
    if (!flow) {
      errors.push(`docs/flows/TRACEABILITY.md: row for unknown flow "${id}"`);
      continue;
    }
    const rowText = JSON.stringify(row);
    if ((row.Coverage || '').trim() !== String(flow.meta.coverage)) {
      errors.push(`docs/flows/TRACEABILITY.md: row "${id}" Coverage "${row.Coverage}" != spec coverage "${flow.meta.coverage}"`);
    }
    for (const t of (Array.isArray(flow.meta.tests) ? flow.meta.tests : [])) {
      if (!rowText.includes('`' + t + '`')) errors.push(`docs/flows/TRACEABILITY.md: row "${id}" does not list test ${t}`);
    }
  }
  for (const id of byId.keys()) {
    if (!seen.has(id)) errors.push(`docs/flows/TRACEABILITY.md: flow "${id}" is not mapped`);
  }
  const paths = new Set([...src.matchAll(/`([^`\s]+)`/g)].map((m) => m[1]));
  for (const p of paths) {
    if (!/^(server|client|scripts|shared)\//.test(p)) continue;
    if (!/^[A-Za-z0-9_./-]+$/.test(p)) continue;
    if (!exists(p)) errors.push(`docs/flows/TRACEABILITY.md: path does not exist: ${p}`);
  }
}

function checkADRs() {
  const indexFile = path.join(DECISIONS_DIR, 'README.md');
  const indexSrc = existsSync(indexFile) ? readFileSync(indexFile, 'utf8') : '';
  for (const full of walkMd(DECISIONS_DIR)) {
    const name = path.basename(full);
    if (name === 'README.md' || name === 'ADR-TEMPLATE.md') continue;
    if (!/^ADR-\d{4}-.+\.md$/.test(name)) continue;
    const src = readFileSync(full, 'utf8');
    const supersedesLine = src.match(/^\s*(?:[-*]\s*)?(?:\*\*)?Supersedes(?:\*\*)?[.:]\s*(.*)$/m);
    if (!supersedesLine) {
      warnings.push(`${rel(full)}: legacy ADR has no Supersedes line`);
    } else if (supersedesLine[1].trim() === '') {
      errors.push(`${rel(full)}: Supersedes line is empty`);
    }
    if (!indexSrc.includes(`./${name}`)) {
      errors.push(`docs/decisions/README.md: ADR file ${name} is not indexed`);
    }
  }
}

// ---------- impact (direct + 1-hop transitive) ----------

function nameOf(flow) {
  return String(flow.meta.flow_id || flow.relFromFlows.replace(/\.md$/, ''));
}

function impact(flows, rawTargets) {
  const targets = [];
  for (const t of rawTargets) {
    const p = toPosix(String(t)).trim().replace(/^\.\//, '').replace(/\/+$/, '');
    if (!p) continue;
    if (hasGlob(p)) targets.push(...expandGlob(p));
    else targets.push(p);
  }
  if (targets.length === 0) {
    console.log('No flow specs impacted by: (none)');
    return;
  }
  const direct = [];
  for (const flow of flows) {
    const matched = new Set();
    const extra = [].concat(flow.meta.tests || [], flow.meta.adrs || []).map((x) => toPosix(String(x)));
    for (const t of targets) {
      for (const f of flow.matchedFiles) {
        if (f === t || f.startsWith(t + '/') || t.startsWith(f + '/')) matched.add(f);
      }
      for (const e of extra) {
        if (e === t || e.endsWith('/' + path.posix.basename(t))) matched.add(e);
      }
    }
    if (matched.size > 0) direct.push({ flow, matched: [...matched].sort() });
  }
  if (direct.length === 0) {
    console.log('No flow specs impacted by: ' + targets.join(', '));
    return;
  }
  const directIds = new Set(direct.map((d) => nameOf(d.flow)));
  const tokensOf = (flow) => new Set([].concat(
    (flow.meta.entities || []).map((x) => String(x).toLowerCase()),
    (flow.meta.statuses_events || []).map(String),
  ));
  const shared = new Map();
  for (const d of direct) {
    for (const tok of tokensOf(d.flow)) {
      if (!shared.has(tok)) shared.set(tok, new Set());
      shared.get(tok).add(nameOf(d.flow));
    }
  }
  const transitive = [];
  for (const flow of flows) {
    const id = nameOf(flow);
    if (directIds.has(id)) continue;
    const sharedTokens = [...tokensOf(flow)].filter((tok) => shared.has(tok));
    if (sharedTokens.length > 0) transitive.push({ flow, sharedTokens: sharedTokens.sort() });
  }
  console.log('Direct impacts:');
  for (const { flow, matched } of direct) {
    const m = flow.meta;
    console.log(`- ${nameOf(flow)} [${m.tier}/${m.status}/${m.coverage}${m.mismatch === 'MISMATCH_FOUND' ? '/MISMATCH_FOUND' : ''}]`);
    console.log(`  matched: ${matched.join(', ')}`);
    console.log(`  roles: ${(m.roles || []).join(', ')}`);
    console.log(`  verify: ${m.verify}`);
  }
  const state = [...shared.keys()].sort();
  if (state.length) console.log('Shared state touched: ' + state.join(', '));
  console.log('Transitive impacts (sibling flows sharing entities / statuses_events):');
  if (transitive.length === 0) {
    console.log('- (none)');
  } else {
    for (const { flow, sharedTokens } of transitive) {
      console.log(`- ${nameOf(flow)} [${flow.meta.tier}/${flow.meta.status}/${flow.meta.coverage}] shared: ${sharedTokens.join(', ')}`);
    }
  }
}

function gitDiffFiles() {
  try {
    const tracked = execFileSync('git', ['-C', ROOT, 'diff', '--name-only', 'HEAD'], { encoding: 'utf8' });
    const untracked = execFileSync('git', ['-C', ROOT, 'ls-files', '--others', '--exclude-standard'], { encoding: 'utf8' });
    return [...tracked.split('\n'), ...untracked.split('\n')].map((s) => toPosix(s.trim())).filter(Boolean);
  } catch {
    return [];
  }
}

// ---------- unmapped coverage report ----------

function isIgnoredForCoverage(p) {
  for (const rule of UNMAPPED_EXCLUSIONS) if (rule.test(p)) return rule.label;
  return null;
}

function unmappedReport(flows) {
  const all = repoSourceFiles().filter((f) => !f.startsWith('server/migrations/'));
  const inRoots = all.filter((f) => SOURCE_ROOTS.some((r) => f.startsWith(r + '/')));
  const ignoredByLabel = new Map();
  const candidates = [];
  for (const f of all) {
    if (!inRoots.includes(f)) continue;
    const label = isIgnoredForCoverage(f);
    if (label) {
      ignoredByLabel.set(label, (ignoredByLabel.get(label) || 0) + 1);
    } else {
      candidates.push(f);
    }
  }
  const mapped = new Set();
  for (const flow of flows) for (const f of flow.matchedFiles) mapped.add(f);
  const unmapped = candidates.filter((f) => !mapped.has(f));
  const mappedCount = candidates.length - unmapped.length;
  const pct = candidates.length ? ((mappedCount / candidates.length) * 100).toFixed(1) : '100.0';

  console.log('Coverage roots: ' + SOURCE_ROOTS.join(', ') + ' (ext: ' + [...SOURCE_EXTS].join(', ') + ')');
  console.log('Exclusions:');
  for (const rule of UNMAPPED_EXCLUSIONS) console.log(`- ${rule.label} (${ignoredByLabel.get(rule.label) || 0} files)`);
  console.log(`Total domain files: ${candidates.length}`);
  console.log(`Mapped via source_globs: ${mappedCount} (${pct}%)`);
  console.log(`Intentionally ignored infra: ${[...ignoredByLabel.values()].reduce((a, b) => a + b, 0)}`);
  console.log(`Remaining unmapped: ${unmapped.length}`);
  if (unmapped.length) {
    const groups = new Map();
    for (const f of unmapped) {
      const parts = f.split('/');
      const key = parts.slice(0, Math.min(parts.length - 1, 4)).join('/');
      if (!groups.has(key)) groups.set(key, []);
      groups.get(key).push(f);
    }
    console.log('Unmapped by directory:');
    for (const [dir, files] of [...groups.entries()].sort()) {
      console.log(`- ${dir} (${files.length})`);
      for (const f of files) console.log(`    ${f}`);
    }
  }
}

const argv = process.argv.slice(2);
const flows = loadFlows();

if (argv[0] === '--impact') {
  const targets = [];
  for (const arg of argv.slice(1)) {
    if (!arg.startsWith('--')) targets.push(...arg.split(',').map((s) => s.trim()).filter(Boolean));
  }
  impact(flows, targets);
  process.exit(0);
}
if (argv[0] === '--git-diff') {
  const changed = gitDiffFiles();
  if (changed.length === 0) {
    console.log('No changed files in the working tree.');
    process.exit(0);
  }
  console.log('Changed files: ' + changed.length);
  impact(flows, changed);
  process.exit(0);
}
if (argv[0] === '--unmapped') {
  unmappedReport(flows);
  process.exit(0);
}

const schema = loadSchemaEntities();
validateFlows(flows, schema);
checkIndex(flows);
checkTraceability(flows);
checkADRs();

for (const w of warnings) console.log(`WARN ${w}`);
for (const e of errors) console.log(`ERROR ${e}`);
if (errors.length) {
  console.log(`check-flows FAILED: ${errors.length} error(s), ${warnings.length} warning(s), ${flows.length} flow(s) checked`);
  process.exit(1);
}
console.log(`check-flows OK: ${flows.length} flow(s), ${warnings.length} warning(s)`);
