#!/usr/bin/env node
// scan-content.mjs — deterministic AST content extractor (no network, no npm install).
// Uses the TypeScript compiler API already installed in client/web/node_modules.
// Writes audit-out/content-inventory.json and prints histogram + noise counts.
import { createHash } from 'node:crypto';
import { mkdirSync, readdirSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { dirname, join, relative, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..', '..');
const WEB = join(ROOT, 'client', 'web');
const OUT = join(ROOT, 'audit-out');

async function loadTypeScript() {
  const candidates = [
    join(WEB, 'node_modules', 'typescript', 'lib', 'typescript.js'),
    join(ROOT, 'e2e', 'node_modules', 'typescript', 'lib', 'typescript.js'),
  ];
  for (const p of candidates) {
    try {
      statSync(p);
      return await import(pathToFileURL(p).href);
    } catch {
      /* try next */
    }
  }
  try {
    const require = createRequire(join(WEB, 'package.json'));
    return require('typescript');
  } catch {
    console.error('scan-content: typescript not found. Run `cd client/web && npm ci` first (no packages are installed by this script).');
    process.exit(1);
  }
}

const SCAN_DIRS = [
  'client/web/src/app/(site)',
  'client/web/src/app/(portals)',
  'client/web/src/screens',
  'client/web/src/features',
  'client/web/src/components',
  'client/web/src/data',
];

const COPY_PROPS = new Set([
  'title', 'subtitle', 'description', 'label', 'placeholder', 'heading', 'helper',
  'emptyText', 'tooltip', 'cta', 'message', 'banner', 'badge', 'hint', 'sub', 'confirmLabel',
]);
const SKIP_PROPS = new Set(['className', 'style', 'href', 'src', 'key', 'id', 'type', 'data-testid', 'name', 'htmlFor', 'value', 'role']);
const SENSITIVE = /(\u20b9|%|\bTNEA\b|\b20\d{2}\b|\b(?:500|1500|60|30|15)\b|sandbox|demo|prototype|reviewer|mock)/i;
const PUNCT_ONLY = /^[\s\W_]+$/u;
const ID_LIKE = /^[a-z0-9_]+$|^[A-Z0-9_]+$/;
const ROUTE_RE = /client\/web\/src\/(app\/\(site\)|app\/\(portals\)|screens|features|components|data)\/(.*)$/;

function walk(dir, acc = []) {
  let entries;
  try { entries = readdirSync(dir); } catch { return acc; }
  for (const name of entries) {
    if (name === 'node_modules' || name === '.next' || name.startsWith('.')) continue;
    const full = join(dir, name);
    const st = statSync(full);
    if (st.isDirectory()) walk(full, acc);
    else if (/\.(ts|tsx)$/.test(name) && !/\.test\.tsx?$/.test(name)) acc.push(full);
  }
  return acc;
}

function routeOf(rel) {
  const m = rel.match(ROUTE_RE);
  if (!m) return rel;
  const [, surface, rest] = m;
  if (surface.includes('(site)')) return '/site/' + rest.replace(/\/?page\.tsx$/, '').replace(/\/index$/, '');
  if (surface.includes('(portals)')) return '/portals/' + rest.replace(/\/?page\.tsx$/, '');
  return `${surface}/${rest}`;
}

function norm(s) {
  return s.replace(/\s+/g, ' ').trim();
}

function noise(text) {
  if (!text || text.length < 2) return 'short';
  if (PUNCT_ONLY.test(text)) return 'punctuation';
  if (/^[\d.,:/\-–—\s]+$/.test(text)) return 'numeric';
  if (ID_LIKE.test(text) && text.length <= 32) return 'identifier';
  return null;
}

function findEnclosingName(node) {
  let p = node.parent;
  while (p) {
    if ((p.kind === 259 || p.kind === 260 || p.kind === 263) && p.name) return p.name.getText?.() ?? '';
    if (p.kind === 246 && p.name) return p.name.getText?.() ?? '';
    if (p.kind === 215 || p.kind === 216) return p.name?.getText?.() ?? '';
    p = p.parent;
  }
  return 'module';
}

const ts = await loadTypeScript();
const items = [];
const noiseCounts = {};
const files = [];
for (const d of SCAN_DIRS) walk(join(ROOT, d), files);
mkdirSync(OUT, { recursive: true });

let scanned = 0;
for (const file of files) {
  const rel = relative(ROOT, file).replaceAll('\\', '/');
  const src = readFileSync(file, 'utf8');
  scanned++;
  const sf = ts.createSourceFile(rel, src, ts.ScriptTarget.Latest, true, rel.endsWith('x') ? ts.ScriptKind.TSX : ts.ScriptKind.TS);
  const refApi = /api\(|api-client|useQuery|useMutation|\/api\//.test(src);
  const refLocal = /@\/services|local\/store|local\/actions|data\/seed|useDb\(|domain\/rules/.test(src);
  const route = routeOf(rel);

  const emit = (node, kind, text, extraFlags = []) => {
    const t = norm(text);
    const n = noise(t);
    if (n) { noiseCounts[n] = (noiseCounts[n] ?? 0) + 1; return; }
    const pos = sf.getLineAndCharacterOfPosition(node.getStart(sf));
    const flags = [...extraFlags];
    if (SENSITIVE.test(t)) flags.push('business_value_or_keyword');
    if (kind === 'aria-label') flags.push('aria_label');
    items.push({
      id: createHash('sha1').update(`${rel}:${pos.line}:${pos.character}:${kind}:${t}`).digest('hex').slice(0, 16),
      file: rel,
      line: pos.line + 1,
      col: pos.character + 1,
      kind,
      component: findEnclosingName(node),
      route_or_portal: route,
      text_sample: t.length > 160 ? t.slice(0, 157) + '…' : t,
      char_len: t.length,
      flags,
      references_api: refApi,
      references_local_seed: refLocal,
      bucket: 'UNCLASSIFIED',
    });
  };

  const visit = (node) => {
    // JSX text
    if (node.kind === ts.SyntaxKind.JsxText) {
      const raw = node.getText(sf);
      if (!/^[\s]*$/.test(raw)) emit(node, 'jsx_text', norm(raw));
      return;
    }
    // JSX attributes
    if (node.kind === ts.SyntaxKind.JsxAttribute && node.name && node.initializer) {
      const name = node.name.getText(sf);
      if (SKIP_PROPS.has(name)) {
        noiseCounts['skipped_props:' + name] = (noiseCounts['skipped_props:' + name] ?? 0) + 1;
        return;
      }
      const isCopy = COPY_PROPS.has(name) || name === 'aria-label';
      if (!isCopy) {
        noiseCounts['other_props'] = (noiseCounts['other_props'] ?? 0) + 1;
        return;
      }
      const init = node.initializer;
      let text = null;
      if (init.kind === ts.SyntaxKind.StringLiteral) text = init.text;
      else if (init.kind === ts.SyntaxKind.JsxExpression && init.expression) {
        const ex = init.expression;
        if (ex.kind === ts.SyntaxKind.StringLiteral || ex.kind === ts.SyntaxKind.NoSubstitutionTemplateLiteral) text = ex.text;
        else if (ex.kind === ts.SyntaxKind.TemplateExpression) text = ex.getText(sf).replace(/^`|`$/g, '');
      }
      if (text != null) emit(node, name === 'aria-label' ? 'aria-label' : `prop:${name}`, text);
      return;
    }
    // Module-level arrays/objects holding copy
    if (node.kind === ts.SyntaxKind.VariableDeclaration && node.initializer && node.parent?.parent?.parent === sf) {
      const init = node.initializer;
      if (init.kind === ts.SyntaxKind.ArrayLiteralExpression || init.kind === ts.SyntaxKind.ObjectLiteralExpression) {
        const collect = (n) => {
          if (n.kind === ts.SyntaxKind.StringLiteral || n.kind === ts.SyntaxKind.NoSubstitutionTemplateLiteral) {
            if (n.text.length >= 12) emit(n, 'module_data', n.text);
            return;
          }
          ts.forEachChild(n, collect);
        };
        collect(init);
      }
    }
    ts.forEachChild(node, visit);
  };
  visit(sf);
}

const byFile = {};
for (const it of items) byFile[it.file] = (byFile[it.file] ?? 0) + 1;
const top25 = Object.entries(byFile).sort((a, b) => b[1] - a[1]).slice(0, 25);
const filteredTotal = Object.values(noiseCounts).reduce((a, b) => a + b, 0);

const outPath = join(OUT, 'content-inventory.json');
writeFileSync(outPath, JSON.stringify({ generated_at: new Date().toISOString(), scanned_files: scanned, extracted: items.length, filtered_noise_count: filteredTotal, filtered_noise_by_reason: noiseCounts, items }, null, 1));
console.log(`scan-content: scanned ${scanned} files; extracted ${items.length}; filtered noise ${filteredTotal}`);
console.log('top 25 files by content density:');
for (const [f, n] of top25) console.log(`  ${String(n).padStart(5)}  ${f}`);
