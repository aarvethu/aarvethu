/// <reference path="../types/playwright-test.d.ts" />
import { Page } from '@playwright/test';
import * as fs from 'fs';
import * as path from 'path';

export const VIEWPORTS = [
  { width: 360, height: 800 },
  { width: 390, height: 844 },
  { width: 768, height: 1024 },
  { width: 1024, height: 768 },
  { width: 1280, height: 720 },
  { width: 1440, height: 900 },
];

export interface GeometryIssue {
  viewport: string;
  kind: string;
  detail: string;
  selector: string;
}

export interface GeometryReport {
  passed: boolean;
  clips: Record<string, GeometryIssue[]>;
  screenshots: string[];
}

function isMobileWidth(width: number): boolean {
  return width === 360 || width === 390;
}

async function auditViewport(page: Page, width: number, height: number): Promise<GeometryIssue[]> {
  return page.evaluate(
    ({ width, height, mobile }) => {
      const issues: Array<{ viewport: string; kind: string; detail: string; selector: string }> = [];
      const viewport = `${width}x${height}`;
      const main = document.querySelector('main') ?? document.body;

      const visible = (el: Element): boolean => {
        const r = (el as HTMLElement).getBoundingClientRect();
        if (r.width <= 0 || r.height <= 0) return false;
        const s = getComputedStyle(el as HTMLElement);
        return s.visibility !== 'hidden' && s.display !== 'none' && parseFloat(s.opacity) > 0.05;
      };

      const selectorOf = (el: Element): string => {
        const tag = el.tagName.toLowerCase();
        const id = el.id ? `#${el.id}` : '';
        const cls = typeof el.className === 'string' && el.className.trim()
          ? '.' + el.className.trim().split(/\s+/).slice(0, 3).join('.')
          : '';
        return `${tag}${id}${cls}`.slice(0, 120);
      };

      const push = (kind: string, detail: string, el: Element) => {
        if (issues.length < 120) issues.push({ viewport, kind, detail, selector: selectorOf(el) });
      };

      // 1. Document horizontal overflow
      const doc = document.documentElement;
      if (doc.scrollWidth > doc.clientWidth + 1) {
        push('doc-horizontal-overflow', `scrollWidth ${doc.scrollWidth} > clientWidth ${doc.clientWidth}`, doc);
      }

      const mainRect = main.getBoundingClientRect();

      // 2. Element overflow beyond viewport/main bounds
      main.querySelectorAll('*').forEach((el) => {
        if (!visible(el)) return;
        const r = el.getBoundingClientRect();
        if (r.right > window.innerWidth + 1 || r.left < -1) {
          push('element-overflow', `rect left ${Math.round(r.left)} right ${Math.round(r.right)} beyond ${window.innerWidth}`, el);
        }
      });

      // 3. Nested padding crushing content width < 280px on 360/390
      if (mobile) {
        main.querySelectorAll('*').forEach((el) => {
          if (!visible(el)) return;
          const s = getComputedStyle(el as HTMLElement);
          const pl = parseFloat(s.paddingLeft) || 0;
          const pr = parseFloat(s.paddingRight) || 0;
          if (pl + pr <= 0 || el.children.length === 0) return;
          const r = el.getBoundingClientRect();
          const contentWidth = r.width - pl - pr;
          if (contentWidth > 0 && contentWidth < 280 && r.width <= 360) {
            push('nested-padding-crushed', `content width ${Math.round(contentWidth)} < 280`, el);
          }
        });
      }

      // 4. Border-in-border >= 2 levels deep
      const hasBorder = (el: Element): boolean => {
        const s = getComputedStyle(el as HTMLElement);
        const widths = [s.borderTopWidth, s.borderRightWidth, s.borderBottomWidth, s.borderLeftWidth].map((v) => parseFloat(v) || 0);
        const styles = [s.borderTopStyle, s.borderRightStyle, s.borderBottomStyle, s.borderLeftStyle];
        return widths.some((w, i) => w > 0 && styles[i] !== 'none' && styles[i] !== 'hidden');
      };
      main.querySelectorAll('*').forEach((el) => {
        if (!visible(el) || !hasBorder(el)) return;
        let depth = 0;
        let p: Element | null = el.parentElement;
        while (p && p !== main.parentElement) {
          if (hasBorder(p) && visible(p)) depth += 1;
          p = p.parentElement;
        }
        if (depth >= 2) push('border-in-border', `border nesting depth ${depth + 1}`, el);
      });

      // 5. Touch targets < 40px on 360/390
      if (mobile) {
        main.querySelectorAll('button, a[href], [role="button"], input, select, textarea, summary').forEach((el) => {
          if (!visible(el)) return;
          const r = el.getBoundingClientRect();
          if (r.width < 40 || r.height < 40) {
            push('touch-target', `size ${Math.round(r.width)}x${Math.round(r.height)} < 40`, el);
          }
        });
      }

      // 6. Contrast < 4.5:1
      const parseColor = (c: string): [number, number, number, number] => {
        const m = c.match(/rgba?\(([^)]+)\)/);
        if (!m) return [0, 0, 0, 1];
        const parts = m[1].split(',').map((x) => parseFloat(x.trim()));
        return [parts[0] || 0, parts[1] || 0, parts[2] || 0, parts.length > 3 ? parts[3] : 1];
      };
      const lum = ([r, g, b]: [number, number, number, number]): number => {
        const f = (v: number) => {
          const s = v / 255;
          return s <= 0.03928 ? s / 12.92 : Math.pow((s + 0.055) / 1.055, 2.4);
        };
        return 0.2126 * f(r) + 0.7152 * f(g) + 0.0722 * f(b);
      };
      const ratio = (a: number[], b: number[]): number => {
        const l1 = Math.max(a[0], b[0]);
        const l2 = Math.min(a[0], b[0]);
        return (l1 + 0.05) / (l2 + 0.05);
      };
      const effectiveBg = (el: Element): [number, number, number, number] => {
        let p: Element | null = el;
        while (p) {
          const c = parseColor(getComputedStyle(p as HTMLElement).backgroundColor);
          if (c[3] > 0.05) return c;
          p = p.parentElement;
        }
        return [255, 255, 255, 1];
      };
      main.querySelectorAll('*').forEach((el) => {
        if (!visible(el)) return;
        const ownText = Array.from(el.childNodes)
          .filter((n) => n.nodeType === Node.TEXT_NODE)
          .map((n) => (n.textContent || '').trim())
          .join(' ');
        if (!ownText) return;
        const s = getComputedStyle(el as HTMLElement);
        const fg = parseColor(s.color);
        const bg = effectiveBg(el);
        // Composite translucent foreground over background
        const a = fg[3];
        const comp = [fg[0] * a + bg[0] * (1 - a), fg[1] * a + bg[1] * (1 - a), fg[2] * a + bg[2] * (1 - a)];
        const fgLum = lum([comp[0], comp[1], comp[2], 1]);
        const bgLum = lum(bg);
        const realRatio = (Math.max(fgLum, bgLum) + 0.05) / (Math.min(fgLum, bgLum) + 0.05);
        if (realRatio < 4.5) {
          push('contrast', `${realRatio.toFixed(2)}:1 < 4.5 (${s.color} on rgb(${Math.round(bg[0])},${Math.round(bg[1])},${Math.round(bg[2])}))`, el);
        }
      });

      // 7. Vertical clipping in overflow-hidden/fixed-height boxes
      main.querySelectorAll('*').forEach((el) => {
        if (!visible(el)) return;
        const s = getComputedStyle(el as HTMLElement);
        const hidden = s.overflowY === 'hidden' || s.overflowY === 'clip';
        if (!hidden) return;
        if (el.scrollHeight > el.clientHeight + 2 && el.clientHeight > 0) {
          push('vertical-clipping', `scrollHeight ${el.scrollHeight} > clientHeight ${el.clientHeight}`, el);
        }
      });

      // 8. Occlusion via elementsFromPoint over visible text/buttons/cells in <main>
      const candidates = main.querySelectorAll(
        'p, span, a, button, h1, h2, h3, h4, li, td, th, label, [role="button"], [role="cell"], [role="columnheader"]'
      );
      let checked = 0;
      candidates.forEach((el) => {
        if (checked > 600) return;
        if (!visible(el)) return;
        const txt = (el.textContent || '').trim();
        if (!txt) return;
        const r = el.getBoundingClientRect();
        if (r.bottom < mainRect.top || r.top > mainRect.bottom) return;
        if (r.top < 0 || r.bottom > window.innerHeight) return;
        const points: Array<[number, number]> = [
          [r.left + r.width / 2, r.top + r.height / 2],
          [r.left + Math.min(8, r.width / 2), r.top + r.height / 2],
          [r.right - Math.min(8, r.width / 2), r.top + r.height / 2],
        ];
        for (const [cx, cy] of points) {
          if (cx < 0 || cy < 0 || cx > window.innerWidth || cy > window.innerHeight) continue;
          const stack = document.elementsFromPoint(cx, cy);
          if (stack.length === 0) continue;
          const hit = stack[0];
          if (hit !== el && !el.contains(hit) && !hit.contains(el)) {
            const hitStyle = getComputedStyle(hit as HTMLElement);
            if (hitStyle.pointerEvents === 'none') continue;
            push('occluded', `point (${Math.round(cx)},${Math.round(cy)}) hits ${selectorOf(hit)}`, el);
            break;
          }
        }
        checked += 1;
      });

      return issues;
    },
    { width, height, mobile: isMobileWidth(width) }
  );
}

export async function auditGeometry(
  page: Page,
  opts: { label: string; failureDir: string }
): Promise<GeometryReport> {
  const clips: Record<string, GeometryIssue[]> = {};
  const screenshots: string[] = [];
  const originalViewport = page.viewportSize();
  fs.mkdirSync(opts.failureDir, { recursive: true });

  for (const vp of VIEWPORTS) {
    await page.setViewportSize({ width: vp.width, height: vp.height });
    await page.waitForTimeout(150);
    const issues = await auditViewport(page, vp.width, vp.height);
    if (issues.length > 0) {
      clips[`${vp.width}x${vp.height}`] = issues;
      const safeLabel = opts.label.replace(/[^A-Za-z0-9._-]+/g, '_');
      const file = path.join(opts.failureDir, `${safeLabel}_${vp.width}x${vp.height}.png`);
      await page.screenshot({ path: file, fullPage: false });
      screenshots.push(file);
    }
  }

  if (originalViewport) await page.setViewportSize(originalViewport);
  return { passed: Object.keys(clips).length === 0, clips, screenshots };
}
