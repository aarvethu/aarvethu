'use client';
// use-spotlight.ts — pointer-tracking glow for cards (user-directed 2026-12-14).
// Attach the returned ref to an element carrying `aur-spotlight`; the CSS
// primitive paints a soft radial highlight under the cursor. Coordinates are
// written as custom properties inside one rAF, so scrolling/hover never forces
// a React render. Decorative only: the glow is removed entirely under
// prefers-reduced-motion.
import { useEffect, useRef } from 'react';

export function useSpotlight<T extends HTMLElement = HTMLDivElement>() {
  const ref = useRef<T | null>(null);

  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    let raf = 0;
    let x = 0;
    let y = 0;

    const apply = () => {
      el.style.setProperty('--aur-mx', `${x}px`);
      el.style.setProperty('--aur-my', `${y}px`);
      raf = 0;
    };

    const onMove = (event: PointerEvent) => {
      const rect = el.getBoundingClientRect();
      x = event.clientX - rect.left;
      y = event.clientY - rect.top;
      if (!raf) raf = requestAnimationFrame(apply);
    };

    const onLeave = () => {
      el.style.removeProperty('--aur-mx');
      el.style.removeProperty('--aur-my');
    };

    el.addEventListener('pointermove', onMove, { passive: true });
    el.addEventListener('pointerleave', onLeave, { passive: true });
    return () => {
      el.removeEventListener('pointermove', onMove);
      el.removeEventListener('pointerleave', onLeave);
      if (raf) cancelAnimationFrame(raf);
    };
  }, []);

  return ref;
}
