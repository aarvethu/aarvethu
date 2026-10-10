#!/usr/bin/env node
/*
 * Guard against the corrupted-.next failure mode.
 *
 * Build-vs-dev: running `next build` while a `next dev` server is live shares
 * client/.next and overwrites the dev server's on-demand, unhashed chunks with
 * hashed production files — the dev server then serves HTML referencing chunk
 * names that no longer exist → 404s on main-app.js / app-pages-internals.js /
 * app/layout.js / app/page.js / css/app/layout.css and the React app never
 * boots.
 *
 * Dev-vs-dev: two `next dev` servers sharing one .next continuously clobber
 * each other's chunks the same way. This happens because Next.js silently
 * auto-increments a busy port (3000 → 3001) instead of failing, and the second
 * invocation's predev would otherwise delete .next out from under the live
 * first server.
 *
 * This runs before `dev` and `build` (via the predev/prebuild npm hooks). It
 * refuses to delete .next when another Next.js process is already using this
 * directory, and otherwise clears the stale cache so each mode recompiles from
 * a clean slate.
 */
const fs = require('fs');
const path = require('path');

const webDir = fs.realpathSync(path.join(__dirname, '..'));
const nextDir = path.join(webDir, '.next');

const NEXT_RE = /(^|[\s/\\])next(\s+(dev|build|start)\b|-server\b)/;

function readCmdline(pid) {
  try {
    return fs
      .readFileSync(`/proc/${pid}/cmdline`, 'utf8')
      .split('\0')
      .filter(Boolean)
      .join(' ');
  } catch {
    return '';
  }
}

function readCwd(pid) {
  try {
    return fs.realpathSync(`/proc/${pid}/cwd`);
  } catch {
    return '';
  }
}

// Live-server detection uses /proc, which is Linux-only. On macOS/Windows
// (where /proc is absent) the check is skipped gracefully and we fall back to
// the original delete behavior.
function findLiveNextProcesses() {
  if (!fs.existsSync('/proc')) return [];

  const found = [];
  const self = process.pid;
  let entries;
  try {
    entries = fs.readdirSync('/proc');
  } catch {
    return [];
  }

  for (const entry of entries) {
    if (!/^\d+$/.test(entry)) continue;
    const pid = Number(entry);
    if (pid === self) continue;

    const cmd = readCmdline(pid);
    if (!cmd || !NEXT_RE.test(cmd)) continue;
    if (readCwd(pid) !== webDir) continue;

    found.push({ pid, cmd });
  }
  return found;
}

const live = findLiveNextProcesses();
if (live.length > 0) {
  const list = live
    .map(({ pid, cmd }) => `  PID ${pid}: ${cmd}`)
    .join('\n');
  console.error(
    `clean-next: refusing to delete .next — another Next.js process is already using\n` +
      `${webDir}:\n${list}\n\n` +
      `Stop it first, then rerun \`npm run dev\`. Sharing .next between two Next.js\n` +
      `processes corrupts the chunk cache and causes 404s on main-app.js /\n` +
      `app-pages-internals.js / page.css. If you ran a second \`npm run dev\`, Next\n` +
      `silently moved it to :3001 — kill the stray server and start exactly one.`
  );
  process.exit(1);
}

if (fs.existsSync(nextDir)) {
  fs.rmSync(nextDir, { recursive: true, force: true });
  console.log('clean-next: removed stale .next build cache');
} else {
  console.log('clean-next: no .next cache to clear');
}
