#!/usr/bin/env node
// Zero-dependency Spec-Driven Flow validator (docs/flows + docs/decisions).
// Usage:
//   node scripts/check-flows.mjs
//   node scripts/check-flows.mjs --impact <path>[,<path>...]
//   node scripts/check-flows.mjs --git-diff
// Exit codes: 0 clean (warnings allowed), 1 validation errors.

import { existsSync, readFileSync, readdirSync, statSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const FLOWS_DIR = path.join(ROOT, 'docs', 'flows');
const DECISIONS_DIR = path.join(ROOT, 'docs', 'decisions');
const REQUIRED_META = [
  'flow_id', 'domain', 'tier', 'status', 'coverage', 'mismatch',
  'roles', 'sources', 'tests', 'adrs', 'last_verified', 'verify',
];
const REQUIRED_SECTIONS = [
  'Trigger', 'Actors and permissions', 'Preconditions', 'Main path',
  'Edge cases and refusals', 'Data and side effects', 'Verification',
  'Out of scope / not permission for',
];
const DELTA_SECTIONS = [
  'What changes', 'Why', 'Spec edits', 'Acceptance tests', 'Impact',
  'Rollback', 'Approval',
];
const ROOT_FLOW_FILES = new Set(['README.md', 'INDEX.md', 'TRACEABILITY.md', '_TEMPLATE.md']);
const errors = [];
const warnings = [];

function rel(p) { return path.relative(ROOT, p).split(path.sep).join('/'); }
function exists(relPath) { return existsSync(path.join(ROOT, relPath)); }
function walk(dir) {
  if (!existsSync(dir)) return [];
  const out = [];
  for (const name of readdirSync(dir).sort()) {
    const full = path.join(dir, name);
    const st = statSync(full);
    if (st.isDirectory()) out.push(...walk(full));
    else if (name.endsWith('.md')) out.push(full);
  }
  return out;
}

function parseFrontmatter(src) {
  if (!src.startsWith('---\n')) return { meta: {}, body: src };
  const end = src.indexOf('\n---', 4);
  if (end === -1) return { meta: {}, body: src };
  const lines = src.slice(4, end).split('\n');
  const meta = {};
  let currentList = null;
  for (const line of lines) {
    if (!line.trim() || line.trim().startsWith('#')) continue;
    const listMatch = line.match(/^\s*-\s+(.*)$/);
    if (listMatch && currentList) {
      let v = listMatch[1].trim();
      if ((v.startsWith('"') && v.endsWith('"')) || (v.startsWith("'") && v.endsWith("'"))) v = v.slice(1, -1);
      meta[currentList].push(v);
      continue;
    }
    currentList = null;
    const kv = line.match(/^([A-Za-z0-9_]+):\s*(.*)$/);
    if (!kv) continue;
    const [, key, raw] = kv;
    const val = raw.trim();
    if (val === '') {
      meta[key] = [];
      currentList = key;
    } else if (val.startsWith('[') && val.endsWith(']')) {
      const inner = val.slice(1, -1).trim();
      meta[key] = inner === '' ? [] : inner.split(',').map((s) => s.trim().replace(/^["']|["']$/g, ''));
    } else if (val === 'null') {
      meta[key] = null;
    } else {
      meta[key] = val.replace(/^["']|["']$/g, '');
    }
  }
  const body = src.slice(end + 4).replace(/^\n/, '');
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
  return (lines || []).some((l) => l.trim() !== '' && !/^<!--.*-->$/.test(l.trim()) && l.trim() !== '—' && l.trim() !== '-');
}

function loadFlows() {
  const flows = [];
  for (const full of walk(FLOWS_DIR)) {
    const relFromFlows = rel(full).replace(/^docs\/flows\//, '');
    if (ROOT_FLOW_FILES.has(relFromFlows) || relFromFlows.startsWith('changes/')) continue;
    const src = readFileSync(full, 'utf8');
    flows.push({ full, rel: rel(full), relFromFlows, src, ...parseFrontmatter(src) });
  }
  return flows;
}

function checkPathList(flow, field) {
  const list = Array.isArray(flow.meta[field]) ? flow.meta[field] : [];
  for (const p of list) {
    if (!p || typeof p !== 'string') continue;
    if (!exists(p)) errors.push(`${flow.rel}: ${field} path does not exist: ${p}`);
  }
  return list;
}

function validateFlows(flows) {
  const ids = new Map();
  for (const flow of flows) {
    const { meta, rel: flowPath, relFromFlows } = flow;
    for (const key of REQUIRED_META) {
      if (!(key in meta)) errors.push(`${flowPath}: missing frontmatter field "${key}"`);
    }
    if (meta.flow_id !== relFromFlows.replace(/\.md$/, '')) {
      errors.push(`${flowPath}: flow_id "${meta.flow_id}" must equal path "${relFromFlows.replace(/\.md$/, '')}"`);
    }
    const flowId = String(meta.flow_id || relFromFlows.replace(/\.md$/, ''));
    if (ids.has(flowId)) errors.push(`${flowPath}: duplicate flow_id "${flowId}" (also ${ids.get(flowId)})`);
    ids.set(flowId, flowPath);

    if (meta.domain && flowId.split('/')[0] !== meta.domain) {
      errors.push(`${flowPath}: domain "${meta.domain}" does not match folder "${flowId.split('/')[0]}"`);
    }
    if (!['Draft', 'Active', 'Superseded'].includes(meta.status)) {
      errors.push(`${flowPath}: status must be Draft|Active|Superseded, got "${meta.status}"`);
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

    const sources = checkPathList(flow, 'sources');
    const tests = checkPathList(flow, 'tests');
    const adrs = checkPathList(flow, 'adrs');
    if (sources.length === 0) errors.push(`${flowPath}: sources must list at least one real path`);
    if (meta.tier === 'spine' && adrs.length === 0) {
      errors.push(`${flowPath}: spine flows must reference at least one ADR`);
    }
    if (meta.coverage === 'COVERED' && tests.length === 0) {
      errors.push(`${flowPath}: coverage COVERED requires at least one real test path`);
    }
    if (meta.coverage === 'PARTIAL' && tests.length === 0) {
      errors.push(`${flowPath}: coverage PARTIAL requires at least one real test path`);
    }
    if (meta.last_verified !== null && meta.last_verified !== undefined) {
      if (!/^\d{4}-\d{2}-\d{2}$/.test(String(meta.last_verified))) {
        errors.push(`${flowPath}: last_verified must be a YYYY-MM-DD date or null`);
      }
      if (tests.length === 0) {
        errors.push(`${flowPath}: last_verified requires a real test path (VERIFIED test enforcement)`);
      }
    }

    const sections = sectionsOf(flow.body);
    for (const name of REQUIRED_SECTIONS) {
      if (!(name in sections)) errors.push(`${flowPath}: missing section "## ${name}"`);
      else if (!nonEmptySection(sections[name])) errors.push(`${flowPath}: section "## ${name}" is empty`);
    }
    const verifBody = (sections.Verification || []).join('\n');
    for (const t of tests) {
      if (!verifBody.includes(t)) errors.push(`${flowPath}: Verification section must name test path ${t}`);
    }
    if (meta.verify && !verifBody.includes(meta.verify)) {
      errors.push(`${flowPath}: Verification section must include the exact verify command "${meta.verify}"`);
    }
    if (meta.mismatch === 'MISMATCH_FOUND') {
      const gap = sections['Mismatches and open gaps'];
      if (!gap || !nonEmptySection(gap)) {
        errors.push(`${flowPath}: mismatch MISMATCH_FOUND requires a non-empty "## Mismatches and open gaps" section`);
      }
    }

    const lines = flow.src.trimEnd().split('\n').length;
    if (lines > 150) errors.push(`${flowPath}: ${lines} lines exceeds the 150-line spec budget`);
    else if (lines > 120) warnings.push(`${flowPath}: ${lines} lines (warn >120, fail >150)`);
    if (meta.tier === 'leaf' && lines > 60) warnings.push(`${flowPath}: leaf stub is ${lines} lines (keep leaf stubs compact, <=60)`);
  }
  return ids;
}

function checkIndex(ids) {
  const file = path.join(FLOWS_DIR, 'INDEX.md');
  if (!existsSync(file)) {
    errors.push('docs/flows/INDEX.md: missing flow registry');
    return;
  }
  const src = readFileSync(file, 'utf8');
  const registered = new Set();
  for (const line of src.split('\n')) {
    if (!line.trim().startsWith('|')) continue;
    const cells = line.split('|').slice(1, -1).map((c) => c.trim());
    const m = (cells[0] || '').match(/^`([a-z0-9-]+\/[a-z0-9-]+)`$/);
    if (m) registered.add(m[1]);
  }
  for (const id of ids.keys()) {
    if (!registered.has(id)) errors.push(`docs/flows/INDEX.md: flow "${id}" is not registered`);
  }
  for (const id of registered) {
    if (!ids.has(id)) errors.push(`docs/flows/INDEX.md: registered flow "${id}" has no spec file`);
  }
}

function checkTraceability(ids) {
  const file = path.join(FLOWS_DIR, 'TRACEABILITY.md');
  if (!existsSync(file)) {
    errors.push('docs/flows/TRACEABILITY.md: missing traceability map');
    return;
  }
  const src = readFileSync(file, 'utf8');
  for (const id of ids.keys()) {
    if (!src.includes('`' + id + '`')) errors.push(`docs/flows/TRACEABILITY.md: flow "${id}" is not mapped`);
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
  for (const full of walk(DECISIONS_DIR)) {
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

function checkDeltas() {
  const changesDir = path.join(FLOWS_DIR, 'changes');
  for (const full of walk(changesDir)) {
    const name = path.basename(full);
    if (name === '_DELTA_TEMPLATE.md') continue;
    const src = readFileSync(full, 'utf8');
    const sections = sectionsOf(src);
    for (const nameReq of DELTA_SECTIONS) {
      if (!(nameReq in sections)) errors.push(`${rel(full)}: missing section "## ${nameReq}"`);
      else if (!nonEmptySection(sections[nameReq])) errors.push(`${rel(full)}: section "## ${nameReq}" is empty`);
    }
    const statusMatch = src.match(/\*\*Status\.\*\*\s*([A-Za-z]+)/);
    if (!statusMatch || !['Proposed', 'Approved', 'Rejected', 'Archived'].includes(statusMatch[1])) {
      errors.push(`${rel(full)}: Status must be Proposed|Approved|Rejected|Archived`);
    }
    const affected = src.match(/\*\*Affected flows\.\*\*(.*)/);
    if (affected) {
      for (const m of affected[1].matchAll(/`([^`]+)`/g)) {
        if (!exists(m[1])) errors.push(`${rel(full)}: affected flow path does not exist: ${m[1]}`);
      }
    }
  }
}

function impact(flows, targets) {
  const norm = (s) => s.replace(/^\.\//, '').replace(/\/+$/, '');
  const wanted = targets.map(norm).filter(Boolean);
  const results = [];
  for (const flow of flows) {
    const meta = flow.meta;
    const list = [].concat(meta.sources || [], meta.tests || [], meta.adrs || []);
    const matched = new Set();
    for (const w of wanted) {
      const base = path.posix.basename(w);
      for (const item of list) {
        const p = norm(String(item));
        if (p === w || p.startsWith(w + '/') || w.startsWith(p + '/')) matched.add(p);
      }
      if (w.includes('/') && flow.body.includes(w)) matched.add(w);
      if (base && base.includes('.') && list.some((item) => norm(String(item)).endsWith('/' + base))) matched.add(w);
    }
    if (matched.size > 0) results.push({ flow, matched: [...matched] });
  }
  if (results.length === 0) {
    console.log('No flow specs impacted by: ' + (wanted.join(', ') || '(none)'));
    return;
  }
  const state = new Set();
  console.log('Impacted flows:');
  for (const { flow, matched } of results) {
    const m = flow.meta;
    console.log(`- ${m.flow_id} [${m.tier}/${m.status}/${m.coverage}${m.mismatch === 'MISMATCH_FOUND' ? '/MISMATCH_FOUND' : ''}]`);
    console.log(`  matched: ${matched.join(', ')}`);
    console.log(`  roles: ${(m.roles || []).join(', ')}`);
    console.log(`  verify: ${m.verify}`);
    const data = sectionsOf(flow.body)['Data and side effects'] || [];
    for (const line of data.join('\n').matchAll(/\b[a-z_]+\.[a-z_]+\b/g)) state.add(line[0]);
  }
  if (state.size) {
    console.log('Shared state touched: ' + [...state].sort().join(', '));
  }
}

function gitDiffFiles() {
  try {
    const tracked = execFileSync('git', ['-C', ROOT, 'diff', '--name-only', 'HEAD'], { encoding: 'utf8' });
    const untracked = execFileSync('git', ['-C', ROOT, 'ls-files', '--others', '--exclude-standard'], { encoding: 'utf8' });
    return [...tracked.split('\n'), ...untracked.split('\n')].map((s) => s.trim()).filter(Boolean);
  } catch {
    return [];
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

validateFlows(flows);
checkIndex(new Map(flows.map((f) => [String(f.meta.flow_id || f.relFromFlows.replace(/\.md$/, '')), f.rel])));
checkTraceability(new Map(flows.map((f) => [String(f.meta.flow_id || f.relFromFlows.replace(/\.md$/, '')), f.rel])));
checkADRs();
checkDeltas();

for (const w of warnings) console.log(`WARN ${w}`);
for (const e of errors) console.log(`ERROR ${e}`);
if (errors.length) {
  console.log(`check-flows FAILED: ${errors.length} error(s), ${warnings.length} warning(s), ${flows.length} flow(s) checked`);
  process.exit(1);
}
console.log(`check-flows OK: ${flows.length} flow(s), ${warnings.length} warning(s)`);
