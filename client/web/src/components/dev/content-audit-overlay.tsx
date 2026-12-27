'use client';
// content-audit-overlay.tsx — strict dev-only visual audit aid (zero prod DOM).
// Renders nothing unless NODE_ENV !== "production" AND NEXT_PUBLIC_CONTENT_AUDIT
// === "true". Never changes layout or copy; only outlines existing elements
// and adds a tiny legend chip, so hardcoded text can be spotted at a glance.
import { useEffect } from 'react';
import { isContentAuditEnabled } from '@/lib/content-audit';

const LEGEND_ID = 'content-audit-legend';

function chip(label: string, color: string, background: string): string {
  return (
    `<span style="display:inline-flex;align-items:center;gap:4px;margin-right:8px;">` +
    `<span style="width:10px;height:10px;border-radius:2px;background:${background};border:1px solid ${color};"></span>` +
    `${label}</span>`
  );
}

function ensureLegend(): void {
  if (document.getElementById(LEGEND_ID)) return;
  const el = document.createElement('div');
  el.id = LEGEND_ID;
  el.setAttribute('aria-hidden', 'true');
  el.style.cssText =
    'position:fixed;left:8px;bottom:8px;z-index:2147483647;display:flex;flex-wrap:wrap;' +
    'align-items:center;gap:2px;padding:6px 8px;border-radius:8px;font:11px/1.3 system-ui,sans-serif;' +
    'background:rgba(16,18,24,0.92);color:#fff;pointer-events:none;max-width:calc(100vw - 16px);';
  el.innerHTML =
    chip('Editable', '#22c55e', 'rgba(34,197,94,.25)') +
    chip('Seeded (no UI)', '#f59e0b', 'rgba(245,158,11,.25)') +
    chip('Local seed', '#ef4444', 'rgba(239,68,68,.25)') +
    chip('Hardcoded?', '#fbbf24', 'transparent');
  document.body.appendChild(el);
}

function applyOutline(
  el: HTMLElement,
  color: string,
  style: 'solid' | 'dashed' | 'underline' = 'solid',
): void {
  if (style === 'underline') {
    el.style.textDecoration = `underline dashed ${color}`;
    el.style.textUnderlineOffset = '4px';
    return;
  }
  el.style.outline = `2px ${style} ${color}`;
  el.style.outlineOffset = '2px';
}

function clearMarks(): void {
  const marked = document.querySelectorAll<HTMLElement>('[data-audit-marked]');
  marked.forEach((el) => {
    el.style.outline = '';
    el.style.outlineOffset = '';
    if (el.dataset.auditUnderline === '1') {
      el.style.textDecoration = '';
      el.style.textUnderlineOffset = '';
      delete el.dataset.auditUnderline;
    }
    delete el.dataset.auditMarked;
  });
}

function sweep(): void {
  const roots = document.querySelectorAll<HTMLElement>('main, [data-surface]');
  const root = roots.length ? roots[0]! : document.body;

  clearMarks();

  // Tagged content clusters.
  root.querySelectorAll<HTMLElement>('[data-editable]').forEach((el) => {
    const state = el.dataset.auditState ?? el.dataset.editable ?? 'table.field';
    let color = '#22c55e';
    if (state === 'seeded-no-ui') color = '#f59e0b';
    else if (state === 'local-seed') color = '#ef4444';
    else if (state !== 'table.field' && !el.dataset.auditKey) color = '#fbbf24';
    applyOutline(el, color, state === 'local-seed' ? 'dashed' : 'solid');
    el.dataset.auditMarked = state;
  });

  // Untagged prose candidates (likely hardcoded content).
  root
    .querySelectorAll<HTMLElement>('p, h1, h2, h3, li, td')
    .forEach((el) => {
      if (el.closest('[data-editable]')) return;
      if (el.children.length > 0) return;
      const text = (el.textContent ?? '').replace(/\s+/g, ' ').trim();
      if (text.length < 25) return;
      applyOutline(el, '#fbbf24', 'underline');
      el.dataset.auditUnderline = '1';
      el.dataset.auditMarked = 'hardcoded-candidate';
    });
}

export function ContentAuditOverlay(): null {
  useEffect(() => {
    if (!isContentAuditEnabled()) return;
    ensureLegend();
    sweep();
    const observer = new MutationObserver(() => sweep());
    observer.observe(document.body, { childList: true, subtree: true });
    return () => {
      observer.disconnect();
      document.getElementById(LEGEND_ID)?.remove();
      clearMarks();
    };
  }, []);

  return null;
}

export default ContentAuditOverlay;
