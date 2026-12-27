/// <reference path="../types/playwright-test.d.ts" />
import { Page, Locator } from '@playwright/test';

// Recording-only Demo Director overlay. Injected strictly inside story-video
// recording runs; it never ships in the app bundle and changes no app code.
// Add it in the clip spec's own context (not via fixtures) so the clean
// geometryAudit pass never sees the cursor/caption/ripple.

const CURSOR_TRANSITION_MS = 550;

type DirectorApi = {
  move(x: number, y: number): Promise<void>;
  spotlight(x: number, y: number, w: number, h: number): Promise<void>;
  ripple(x: number, y: number): Promise<void>;
  caption(text: string): void;
};

// Injected at document-start of the recording context: hides only the Next.js
// dev indicator chrome; it never touches real app banners, errors or states.
export function installDemoDirector(page: Page): void {
  page.addInitScript(() => {
    const style = document.createElement('style');
    style.textContent = 'nextjs-portal{display:none!important;visibility:hidden!important;}';
    document.documentElement.appendChild(style);
  });
}

async function api(page: Page): Promise<DirectorApi> {
  await page.evaluate(() => {
    const w = window as unknown as { __demoDirector?: DirectorApi };
    if (w.__demoDirector) return;
    const css = document.createElement('style');
    css.id = 'demo-director-style';
    css.textContent = `
      #demo-cursor{position:fixed;left:0;top:0;width:14px;height:14px;border-radius:50%;
        background:#0F1B3D;border:2px solid #FFFFFF;box-shadow:0 1px 6px rgba(0,0,0,.45);
        z-index:2147483647;pointer-events:none;
        transition:transform 550ms cubic-bezier(.25,.1,.25,1);}
      .demo-spotlight{position:fixed;border:2px solid #0052CC;border-radius:8px;
        z-index:2147483646;pointer-events:none;transition:opacity .3s ease;}
      .demo-ripple{position:fixed;width:12px;height:12px;border-radius:50%;
        border:3px solid #FF6600;z-index:2147483647;pointer-events:none;
        animation:demo-ripple-grow .35s ease-out forwards;}
      @keyframes demo-ripple-grow{from{transform:scale(1);opacity:.9}
        to{transform:scale(5);opacity:0}}
      #demo-caption{position:fixed;left:50%;bottom:28px;transform:translateX(-50%);
        max-width:70%;padding:10px 22px;border-radius:999px;
        background:rgba(15,27,61,.90);color:#FFFFFF;
        font:600 15px/1.35 Inter,system-ui,sans-serif;
        text-align:center;z-index:2147483647;pointer-events:none;
        box-shadow:0 4px 14px rgba(15,27,61,.35);transition:opacity .3s ease;}
    `;
    document.body.appendChild(css);
    const cursor = document.createElement('div');
    cursor.id = 'demo-cursor';
    document.body.appendChild(cursor);
    const director: DirectorApi = {
      move(x, y) {
        const el = document.getElementById('demo-cursor');
        if (!el) return Promise.resolve();
        const cx = Math.min(Math.max(x, 8), window.innerWidth - 8);
        const cy = Math.min(Math.max(y, 8), window.innerHeight - 8);
        el.style.transform = `translate(${cx - 7}px, ${cy - 7}px)`;
        return new Promise((r) => setTimeout(r, 610));
      },
      spotlight(x, y, w, h) {
        const ring = document.createElement('div');
        ring.className = 'demo-spotlight';
        ring.style.left = `${x - 4}px`;
        ring.style.top = `${y - 4}px`;
        ring.style.width = `${w + 8}px`;
        ring.style.height = `${h + 8}px`;
        document.body.appendChild(ring);
        setTimeout(() => { ring.style.opacity = '0'; }, 300);
        setTimeout(() => ring.remove(), 650);
        return Promise.resolve();
      },
      ripple(x, y) {
        const pulse = document.createElement('div');
        pulse.className = 'demo-ripple';
        pulse.style.left = `${x - 6}px`;
        pulse.style.top = `${y - 6}px`;
        document.body.appendChild(pulse);
        setTimeout(() => pulse.remove(), 400);
        return Promise.resolve();
      },
      caption(text) {
        let pill = document.getElementById('demo-caption');
        if (!text) {
          if (pill) { pill.style.opacity = '0'; setTimeout(() => pill?.remove(), 320); }
          return;
        }
        if (!pill) {
          pill = document.createElement('div');
          pill.id = 'demo-caption';
          document.body.appendChild(pill);
        }
        pill.textContent = text;
        pill.style.opacity = '1';
      },
    };
    w.__demoDirector = director;
  });
  return {
    move: (x, y) => page.evaluate(([cx, cy]) => (window as unknown as { __demoDirector: DirectorApi }).__demoDirector.move(cx as number, cy as number), [x, y]),
    spotlight: (x, y, w, h) => page.evaluate(([cx, cy, cw, ch]) => (window as unknown as { __demoDirector: DirectorApi }).__demoDirector.spotlight(cx as number, cy as number, cw as number, ch as number), [x, y, w, h]),
    ripple: (x, y) => page.evaluate(([cx, cy]) => (window as unknown as { __demoDirector: DirectorApi }).__demoDirector.ripple(cx as number, cy as number), [x, y]),
    caption: (text) => page.evaluate((t) => (window as unknown as { __demoDirector: DirectorApi }).__demoDirector.caption(t as string), text),
  };
}

function rand(min: number, max: number): number {
  return min + Math.floor(Math.random() * (max - min));
}

async function center(page: Page, locator: Locator): Promise<{ x: number; y: number; w: number; h: number }> {
  await locator.scrollIntoViewIfNeeded();
  const box = await locator.boundingBox();
  if (!box) throw new Error('demoDirector: target has no bounding box');
  return { x: box.x + box.width / 2, y: box.y + box.height / 2, w: box.width, h: box.height };
}

export async function demoCaption(page: Page, text: string): Promise<void> {
  (await api(page)).caption(text);
}

// Glide the overlay cursor along its eased curve to the element's centre.
export async function demoMoveTo(page: Page, locator: Locator): Promise<void> {
  const c = await center(page, locator);
  await (await api(page)).move(c.x, c.y);
  await page.waitForTimeout(rand(140, 240));
}

// Spotlight ring, glide, expanding click ripple, click, settle pause.
export async function demoClick(page: Page, locator: Locator): Promise<void> {
  const c = await center(page, locator);
  const d = await api(page);
  await d.spotlight(c.x - c.w / 2, c.y - c.h / 2, c.w, c.h);
  await d.move(c.x, c.y);
  await d.ripple(c.x, c.y);
  await locator.click();
  await page.waitForTimeout(rand(900, 1200));
}

// Character-by-character typing; short codes/emails/amounts type slower.
export async function demoType(page: Page, locator: Locator, text: string): Promise<void> {
  await demoClick(page, locator);
  await locator.fill('');
  const delay = text.length <= 8 ? 65 : 58;
  await locator.pressSequentially(text, { delay });
  await page.waitForTimeout(rand(260, 420));
}

// Smooth centered scroll with a settle wait before moving or clicking.
export async function demoScrollTo(page: Page, locator: Locator): Promise<void> {
  await locator.evaluate((el) => el.scrollIntoView({ behavior: 'smooth', block: 'center' }));
  await page.waitForTimeout(rand(800, 1000));
}

// Native <select> and Aarvethu SearchSelect pacing (later clips).
export async function demoSelect(page: Page, trigger: Locator, optionLabel: string): Promise<void> {
  const tag = await trigger.evaluate((el) => el.tagName.toLowerCase());
  if (tag === 'select') {
    await demoClick(page, trigger);
    await trigger.selectOption({ label: optionLabel });
  } else {
    await demoClick(page, trigger);
    const option = page.getByRole('option', { name: optionLabel }).first();
    await demoScrollTo(page, option);
    await demoClick(page, option);
  }
}

export async function demoToggle(page: Page, locator: Locator): Promise<void> {
  await demoClick(page, locator);
}

// One narrated step: caption -> move/click/hold. Total step count is set via
// demoSetTotal so the pill reads "Step X/Y".
let stepCount = 0;
let stepTotal = 0;

export function demoSetTotal(page: Page, total: number): void {
  stepCount = 0;
  stepTotal = total;
}

export async function demoStep(
  page: Page,
  caption: string,
  action: Locator | (() => Promise<void>),
  opts?: { holdMs?: number }
): Promise<void> {
  stepCount += 1;
  await demoCaption(page, `Step ${stepCount}/${stepTotal} · ${caption}`);
  await page.waitForTimeout(rand(650, 900));
  if (typeof action === 'function') {
    await action();
  } else {
    await demoClick(page, action);
  }
  if (opts?.holdMs) {
    await page.waitForTimeout(opts.holdMs);
  }
}

// Hold readable on a result (toast/modal/updated row/ledger entry): wait for
// the element, glide toward it, then hold 2.0-2.5s before the clip moves on.
export async function demoHoldResult(page: Page, locator: Locator, ms?: number): Promise<void> {
  await locator.waitFor({ state: 'visible', timeout: 15000 });
  try {
    const c = await center(page, locator);
    await (await api(page)).move(c.x, c.y);
  } catch {
    // element may vanish mid-move (transient toast); the hold still runs
  }
  await page.waitForTimeout(ms ?? rand(2000, 2500));
}

// Prove persistence with a clean reload, narrated, no harsh cuts.
export async function demoReload(page: Page, caption: string): Promise<void> {
  await demoCaption(page, caption);
  await page.waitForTimeout(600);
  await page.reload();
  await page.waitForLoadState('networkidle');
  await page.waitForTimeout(800);
}
