 'use client';
 // (The directive is required because Card and StatCard now run the craft hooks
 // — useSpotlight/useMagnetic — so the barrel must be a client module. Every
 // existing consumer already renders these from a client boundary.)


 // Shared UI components — ported from reference lines 488–506.
 // Phase 0 §0.10: theme override applied — sand→white, borders→cool gray.
 import React, { useEffect, useRef, useState } from 'react';
 import { T, C, MOTION } from '@/lib/tokens';
 import { I } from './icons';
 import { INDIA_STATES } from '@/lib/india';

 // ─── Craft hooks (user-directed 2026-10) ───────────────────────────────────
 // The motion primitives, in one place, so every component below (and any
 // screen that imports them) gets the same physics. All three write CSS custom
 // properties instead of React state, so a pointer that moves at 120Hz never
 // re-renders a tree — which is also what makes them interruptible: the value
 // is a state the browser interpolates from, not a keyframe replay.

 /** useMagnetic (rule 5) — the button leans toward the pointer (web only). */
 export function useMagnetic<T extends HTMLElement>(enabled = false, pull = 0.16) {
   const ref = useRef<T | null>(null);
   useEffect(() => {
     const el = ref.current;
     if (!el || !enabled) return;
     if (!window.matchMedia('(hover: hover)').matches) return;
     if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
     const move = (e: PointerEvent) => {
       const rect = el.getBoundingClientRect();
       el.style.setProperty('--mx', `${(e.clientX - rect.left - rect.width / 2) * pull}px`);
       el.style.setProperty('--my', `${(e.clientY - rect.top - rect.height / 2) * pull}px`);
     };
     const reset = () => {
       el.style.setProperty('--mx', '0px');
       el.style.setProperty('--my', '0px');
     };
     el.addEventListener('pointermove', move);
     el.addEventListener('pointerleave', reset);
     return () => {
       el.removeEventListener('pointermove', move);
       el.removeEventListener('pointerleave', reset);
     };
   }, [enabled, pull]);
   return ref;
 }

 /** useSpotlight (rule 6) — a radial glow that tracks the pointer (web only).
  * The glow paints above the element's own background and below its children,
  * so a card's text is never tinted. */
 export function useSpotlight<T extends HTMLElement>(enabled = true) {
   const ref = useRef<T | null>(null);
   useEffect(() => {
     const el = ref.current;
     if (!el || !enabled) return;
     if (!window.matchMedia('(hover: hover)').matches) return;
     if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
     const move = (e: PointerEvent) => {
       const rect = el.getBoundingClientRect();
       el.style.setProperty('--mx', `${((e.clientX - rect.left) / rect.width) * 100}%`);
       el.style.setProperty('--my', `${((e.clientY - rect.top) / rect.height) * 100}%`);
     };
     el.addEventListener('pointermove', move);
     return () => el.removeEventListener('pointermove', move);
   }, [enabled]);
   return ref;
 }

 // AnimatedNumber (number-counter primitive) — tweens a value with rAF, so a
 // credit balance / KPI / cart total counts to its new figure instead of
 // snapping. A retarget mid-flight continues from the figure on screen.
 export const AnimatedNumber: React.FC<{
   value: number;
   format?: (n: number) => string;
   duration?: number;
   className?: string;
 }> = ({ value, format = (n) => Math.round(n).toLocaleString('en-IN'), duration = MOTION.base, className }) => {
   const [shown, setShown] = useState(value);
   const done = useRef(value);
   useEffect(() => {
     const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
     const start = done.current;
     if (reduce || start === value) {
       done.current = value;
       setShown(value);
       return;
     }
     let frame = 0;
     const t0 = performance.now();
     const tick = (now: number) => {
       const p = Math.min(1, (now - t0) / duration);
       const eased = 1 - Math.pow(1 - p, 3);
       setShown(start + (value - start) * eased);
       if (p < 1) frame = requestAnimationFrame(tick);
       else done.current = value;
     };
     frame = requestAnimationFrame(tick);
     return () => cancelAnimationFrame(frame);
   }, [value, duration]);
   return <span className={className}>{format(shown)}</span>;
 };

 // DemoTag — "Demo / Sandbox" badge. Unchanged from reference.
 export const DemoTag: React.FC = () => (
   <span
     className="inline-flex items-center gap-1 text-[10px] font-medium px-2 py-0.5 rounded-full"
     style={{ background: `${C.danger}22`, color: C.danger }}
   >
     Demo / Sandbox
   </span>
 );
 
 // Pill — status badges, tags. Reference: background: `${color}1f`.
 export const Pill: React.FC<{ color: string; children: React.ReactNode }> = ({ color, children }) => (
   <span className="text-[11px] font-semibold px-2 py-0.5 rounded-full" style={{ background: `${color}1f`, color }}>
     {children}
   </span>
 );
 
// Card — the base container. Reference: background #fff, border #ece5d6.
// Phase 0 §0.10: border shifted from #ece5d6 to #E5E7EB (cool gray on white).
// hover (Phase C): lifts with a soft shadow for clickable cards (college
// cards on the landing rail / search grid).
export const Card: React.FC<{
  className?: string;
  style?: React.CSSProperties;
  onClick?: () => void;
  hover?: boolean;
  /** Rule 6 — cursor-tracking radial glow (web only). Opt-in per card. */
  spotlight?: boolean;
  children: React.ReactNode;
}> = ({ className = '', style, onClick, hover = false, spotlight = false, children }) => {
  const spot = useSpotlight<HTMLDivElement>(spotlight);
  return (
    <div
      ref={spot}
      className={`aur-card aur-elev-1 rounded-2xl min-w-0 ${spotlight ? 'aur-spotlight' : ''} ${hover ? 'transition-all duration-300 ease-[var(--aur-spring)] hover:-translate-y-0.5 hover:shadow-lg' : ''} ${className}`}
      style={{
        // hsl(var(--lumina-card)) is #FFFFFF in light (identical paint) and the
        // raised card plane in .dark — one line, so a card is never white on a
        // dark canvas (rule 4).
        background: 'hsl(var(--lumina-card))',
        border: `1px solid ${C.border}`,
        ...style,
      }}
      onClick={onClick}
    >
      {children}
    </div>
  );
};

// Btn — primary CTA. Reference tones: jade, copper, midnight, danger.
// New roles (tokens.ts): trust (primary, non-conversion), growth (success),
// action (high-value CTAs only — Apply Now / Check Eligibility / Log in).
// Default tone is trust blue (user-directed deviation 2026-09-25): every
// portal's default button is primary blue; growth stays for success moments
// and action for conversion CTAs.
//
// SUPERSEDED 2026-10-04 (user request): every non-destructive button is orange
// #FF6600 across the web client. All solid/outline tones except `danger` map to
// T.action; `danger` stays red as the destructive/irreversible signal (Delete /
// Suspend / Reject). Ghost stays neutral. Links and focus rings still use
// T.trust — only buttons changed. See AGENTS.md §3.8a.
type Tone = 'jade' | 'copper' | 'midnight' | 'danger' | 'trust' | 'growth' | 'action';
type Variant = 'solid' | 'outline' | 'ghost';
// Enterprise button scale (user-directed 2026-09-25): sm = dense data rows,
// md = current/default 44px touch target, lg = hero conversion CTAs.
type Size = 'sm' | 'md' | 'lg';

// 60-30-10 colour balance (user-directed 2026-12-14, UI & Motion Craft
// Upgrade): #FF6600 is reserved for primary conversion CTAs (`tone="action"` —
// Apply Now / Submit / Confirm / Pay). Secondary and navigation actions default
// to trust blue; success keeps growth green; danger stays the destructive
// signal. The former "every button is orange" mapping spent the accent on every
// control and is retired (its history stays in AGENTS.md §3.8a).
const toneMap: Record<Tone, string> = {
  trust: T.trust,
  action: T.action,
  growth: T.growth,
  jade: T.jade,
  copper: T.trust,
  midnight: T.trust,
  danger: C.danger,
};

const SIZE_CLASS: Record<Size, string> = {
  sm: 'text-xs px-3 py-1.5 min-h-[40px] sm:min-h-[32px]',
  md: 'text-sm px-4 py-2 min-h-[44px]',
  lg: 'text-base px-5 py-2.5 min-h-[48px]',
};

export const Btn: React.FC<{
  tone?: Tone;
  variant?: Variant;
  size?: Size;
  full?: boolean;
  /** Rule 5 — subtle pointer pull (web only). Reserve it for the one primary
   * CTA in a view; a destructive action is never magnetic. */
  magnetic?: boolean;
  className?: string;
  onClick?: () => void;
  disabled?: boolean;
  title?: string;
  type?: 'button' | 'submit' | 'reset';
  'aria-haspopup'?: React.AriaAttributes['aria-haspopup'];
  children: React.ReactNode;
}> = ({ tone = 'trust', variant = 'solid', size = 'md', full = false, magnetic = false, className = '', onClick, disabled, title, type, 'aria-haspopup': ariaHasPopup, children }) => {
  const magnet = useMagnetic<HTMLButtonElement>(magnetic);
  const bg = toneMap[tone] || '#fff';
  const style: React.CSSProperties =
    variant === 'solid'
      ? { background: bg, color: bg === T.action ? '#0F1B3D' : '#fff' }
      : variant === 'outline'
        ? { background: 'transparent', color: bg, border: `1px solid ${bg}` }
        : { background: C.bubble, color: T.charcoal };
  return (
    <button
      ref={magnet}
      // `.aur-press` = scale to 0.96 on :active and spring back on release
      // (primitive 1), so every button in the app is tactile without a single
      // screen changing: this is the one wrapper they all render through.
      className={`aur-press font-semibold rounded-xl outline-none hover:opacity-90 focus-visible:ring-2 focus-visible:ring-lumina-primary focus-visible:ring-offset-2 disabled:opacity-40 ${magnetic ? 'aur-magnetic' : ''} ${SIZE_CLASS[size]} ${full ? 'w-full' : ''} ${className}`}
      style={style}
      onClick={onClick}
      disabled={disabled}
      title={title}
      type={type}
      aria-haspopup={ariaHasPopup}
    >
      {children}
    </button>
  );
};
 
// Modal — overlay dialog. Reference lines 497–501.
// Mobile: viewport-safe height (calc(100dvh - spacing)), padded container so
// the sheet never exceeds the visible screen on notched phones; the header
// stays sticky while the body scrolls.
export const Modal: React.FC<{
  open: boolean;
  onClose: () => void;
  title: string;
  wide?: boolean;
  children: React.ReactNode;
}> = ({ open, onClose, title, wide, children }) => {
  if (!open) return null;
  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4"
      style={{ background: '#00000066' }}
      onClick={onClose}
    >
      <div
        // Primitive 4: the panel expands from its own origin (scale + rise)
        // instead of appearing, and sits on the top elevation (primitive 3's
        // four-step scale). Backgrounds read the dark-mode surface vars, so the
        // same markup stays correct in .dark (rule 4).
        className="aur-expand-in aur-elev-4 rounded-2xl w-full overflow-hidden flex flex-col"
        style={{
          background: 'hsl(var(--lumina-card))',
          maxWidth: wide ? '42rem' : '28rem',
          maxHeight: 'calc(100dvh - 2rem)',
        }}
        onClick={(e) => e.stopPropagation()}
      >
        <div
          className="flex items-center justify-between px-5 py-4 border-b shrink-0"
          style={{ background: 'hsl(var(--lumina-card))', borderColor: C.border }}
        >
          <p className="font-bold text-sm" style={{ color: T.ink }}>
            {title}
          </p>
          <button
            onClick={onClose}
            aria-label="Close dialog"
            className="aur-press rounded-md"
          >
            <I.X size={18} color={C.muted} />
          </button>
        </div>
        <div className="p-5 overflow-y-auto min-h-0">{children}</div>
      </div>
    </div>
  );
};
 
 // Field — labeled form field wrapper. The generated id connects the visible
 // label to inputs/selects without requiring every caller to duplicate ids.
 // `required` renders the red mandatory asterisk (and an SR-only "(required)")
 // so the star is not the only cue for screen readers.
 // `hint` is muted guidance shown under the control (e.g. "shown as B.Tech CSE",
 // "an allowed character set"); it is suppressed while an `error` is showing, so
 // a validation failure never reads alongside stale advice.
 export const Field: React.FC<{ label?: string; required?: boolean; error?: string; hint?: React.ReactNode; info?: React.ReactNode; children: React.ReactNode }> = ({ label, required, error, hint, info, children }) => {
   const generatedId = React.useId();
   const controlId = React.isValidElement<{ id?: string }>(children)
     ? children.props.id || generatedId
     : generatedId;
   const child = React.isValidElement<{ id?: string; 'aria-invalid'?: boolean }>(children)
     ? React.cloneElement(children, { id: controlId, 'aria-invalid': error ? true : undefined })
     : children;
   return (
     <div>
       {(label || info) && (
         <div className="flex items-center gap-1 mb-1">
           {label && (
             <label htmlFor={controlId} className="text-xs font-medium" style={{ color: C.body }}>
               {label}
               {required && <span aria-hidden className="text-red-500"> *</span>}
               {required && <span className="sr-only"> (required)</span>}
             </label>
           )}
           {info}
         </div>
       )}
       {child}
       {error && <p className="mt-1 text-xs" style={{ color: C.danger }}>{error}</p>}
       {!error && hint && <p className="mt-1 text-xs" style={{ color: C.faint }}>{hint}</p>}
     </div>
   );
 };
 
// TInput — text input. Phase A fix: white surface bg + visible border +
// trust-blue focus ring (the reported "mingles with bg" bug — never render an
// input the same color as the page). className is merged so callers can extend
// instead of clobbering the base styles (props spread last only for value/onChange).
// `size` — 'md' (default, 44px touch target) or 'sm' (compact, dense rows,
// toolbars, inline tables).
type TFieldSize = 'sm' | 'md';
const fieldSize = (s?: TFieldSize) => (s === 'sm' ? 'px-3 py-1.5 min-h-9' : 'px-3 py-2.5 min-h-[44px]');

export const TInput: React.FC<Omit<React.InputHTMLAttributes<HTMLInputElement>, 'size'> & { size?: TFieldSize }> = ({ className = '', style, size, ...props }) => (
  <input
    className={`aur-input w-full rounded-xl text-sm outline-none ${fieldSize(size)} ${className}`}
    style={style}
    {...props}
  />
);

// TSelect — searchable dropdown. Keeps the native <select> prop API (option
// children, value/onChange event) but renders the shared searchable SelectMenu
// so every dropdown opens with a search field as its first control.
export const TSelect: React.FC<Omit<React.SelectHTMLAttributes<HTMLSelectElement>, 'size'> & { size?: TFieldSize }> = ({ className = '', style, size, children, onChange, value, defaultValue, disabled, id, name, ...props }) => {
  const options: SelectOption[] = [];
  React.Children.forEach(children, (child) => {
    if (!React.isValidElement(child) || child.type !== 'option') return;
    const p = child.props as { value?: string | number; children?: React.ReactNode };
    const label = typeof p.children === 'string' || typeof p.children === 'number'
      ? String(p.children)
      : Array.isArray(p.children)
        ? p.children.filter((c) => typeof c === 'string' || typeof c === 'number').join('')
        : p.children != null
          ? String(p.children)
          : '';
    const optionValue = p.value !== undefined ? String(p.value) : label;
    options.push({ value: optionValue, label: label || optionValue });
  });
  const controlled = value !== undefined;
  const [internal, setInternal] = useState(defaultValue !== undefined ? String(defaultValue) : '');
  const current = controlled ? String(value ?? '') : internal;
  const handle = (v: string) => {
    if (!controlled) setInternal(v);
    onChange?.({ target: { value: v, name }, currentTarget: { value: v, name } } as React.ChangeEvent<HTMLSelectElement>);
  };
  return (
    <div className="relative" style={style}>
      <SelectMenu
        id={id}
        options={options}
        value={current}
        onChange={handle}
        disabled={disabled}
        ariaLabel={props['aria-label']}
        triggerClassName={`aur-input flex w-full items-center justify-between gap-2 rounded-xl text-left text-sm outline-none disabled:opacity-50 ${fieldSize(size)} ${className}`}
      />
      {name ? <input type="hidden" name={name} value={current} /> : null}
    </div>
  );
};
 
 // Unavailable — grey italic placeholder for missing data (reference line 519).
 export const Unavailable: React.FC<{ label?: string }> = ({ label = 'Information not available yet.' }) => (
   <p className="text-xs italic flex items-center gap-1.5" style={{ color: C.faint }}>
     <I.Info size={12} /> {label}
   </p>
 );
 
 // ToggleAvail — startup availability status pill (reference line 522).
 export const ToggleAvail: React.FC<{ value?: string }> = ({ value }) => {
   const map: Record<string, [string, string]> = {
     available: ['Available', T.jade],
     not_available: ['Not Available', C.danger],
     not_provided: ['Information Not Provided', C.faint],
   };
   const [text, color] = map[value || 'not_provided'] || map.not_provided;
   return <Pill color={color}>{text}</Pill>;
 };
 
 // YesNo — jade/copper/neutral pill (reference line 527).
 export const YesNo: React.FC<{ value?: boolean }> = ({ value }) => {
   if (value === true) return <Pill color={T.jade}>Yes</Pill>;
   if (value === false) return <Pill color={C.danger}>No</Pill>;
   return <Pill color={C.faint}>Not specified</Pill>;
 };
 
 type SelectOption = { value: string; label: string };
 
 // SearchSelect — filterable dropdown (reference line 507).
 export const SearchSelect: React.FC<{
   id?: string;
   options: SelectOption[];
   value?: string;
   onChange: (v: string) => void;
   placeholder?: string;
   disabled?: boolean;
   emptyText?: string;
 }> = ({ id, options, value, onChange, placeholder = 'Search…', disabled = false, emptyText = 'No options available yet.' }) => {
   const [open, setOpen] = useState(false);
   const [q, setQ] = useState('');
   const selected = options.find((o) => o.value === value);
   const filtered = options.filter((o) => o.label.toLowerCase().includes(q.toLowerCase()));
   return (
     <div className="relative">
        <button
          id={id}
          type="button"
          disabled={disabled}
          onClick={() => setOpen(!open)}
          onKeyDown={(e) => {
            if (e.key === 'Escape') { setOpen(false); setQ(''); }
            if (e.key === 'ArrowDown' && !open) { setOpen(true); }
          }}
          className="aur-input w-full rounded-xl px-3 py-2.5 text-sm text-left flex items-center justify-between gap-2 disabled:opacity-50 min-h-[44px] sm:min-h-[40px]"
          style={{
            color: selected ? T.charcoal : C.faint,
          }}
        >
         {selected ? selected.label : placeholder}
         <I.ArrowR size={13} style={{ transform: open ? 'rotate(90deg)' : 'rotate(0deg)' }} />
       </button>
       {open && (
         <div
           className="absolute z-20 mt-1 w-full rounded-xl shadow-2xl max-h-56 overflow-y-auto"
           style={{ background: 'hsl(var(--lumina-card))', border: '1px solid hsl(var(--lumina-border))' }}
         >
           {/* Concentric inset (Rule 4): outer 12px − 8px padding = 4px. */}
           <div
             className="p-2 sticky top-0"
             style={{
               background: 'hsl(var(--lumina-card))',
               borderBottomLeftRadius: 'calc(var(--aur-r-md) - var(--aur-s-2))',
               borderBottomRightRadius: 'calc(var(--aur-r-md) - var(--aur-s-2))',
             }}
           >
             <TInput
             autoFocus
             value={q}
             onChange={(e) => setQ(e.target.value)}
             placeholder="Search…"
             onKeyDown={(e) => {
               if (e.key === 'Escape') { setOpen(false); setQ(''); }
               if (e.key === 'Enter' && filtered.length === 1) {
                 onChange(filtered[0].value);
                 setOpen(false);
                 setQ('');
               }
             }}
           />
           </div>
           {options.length === 0 ? (
             <p className="text-xs px-3 py-3 text-lumina-muted-foreground">
               {emptyText}
             </p>
           ) : filtered.length === 0 ? (
             <p className="text-xs px-3 py-3 text-lumina-muted-foreground">
               No matches.
             </p>
           ) : (
             filtered.map((o) => (
               <button
                 key={o.value}
                 type="button"
                 onClick={() => {
                   onChange(o.value);
                   setOpen(false);
                   setQ('');
                 }}
                 className="aur-interactive w-full text-left px-3 py-2 text-sm hover:bg-lumina-primary/10 min-h-[40px]"
                  style={{
                    color: 'hsl(var(--lumina-foreground))',
                    background: o.value === value ? 'hsl(var(--lumina-primary) / 0.12)' : 'transparent',
                    borderRadius: 'calc(var(--aur-r-md) - var(--aur-s-2))',
                  }}
               >
                 {o.label}
               </button>
             ))
           )}
         </div>
       )}
     </div>
   );
 };
 
 // SelectMenu — shared Lumina dropdown (user-directed 2026-10-11, §6.1c / §6.1aq).
 // Replaces every native <select> on the landing hero (location pill) and the
 // Super Admin panels with one modern, keyboard-accessible listbox. No new npm
 // dependency — plain React. The default trigger is an aur-input-style button;
 // callers may pass `renderTrigger` for a bespoke trigger (the landing pill) and
 // `options` may include a leading empty-value option ("All India") when the
 // choice is optional. Radii follow §3.8b (panel rounded-2xl, trigger rounded-xl).
 export const SelectMenu: React.FC<{
   options: SelectOption[];
   value: string;
   onChange: (v: string) => void;
   placeholder?: string;
   disabled?: boolean;
   id?: string;
   className?: string;
   triggerClassName?: string;
   panelClassName?: string;
   emptyText?: string;
   ariaLabel?: string;
   renderTrigger?: (p: { open: boolean; label: string }) => React.ReactNode;
 }> = ({
   options, value, onChange, placeholder = 'Select…', disabled = false, id,
   className = '', triggerClassName = '', panelClassName = '',
   emptyText = 'No options available yet.', ariaLabel, renderTrigger,
 }) => {
   const [open, setOpen] = useState(false);
   const [query, setQuery] = useState('');
   const [activeIndex, setActiveIndex] = useState(0);
   const rootRef = useRef<HTMLDivElement>(null);
   const panelRef = useRef<HTMLDivElement>(null);
   const selected = options.find((o) => o.value === value);
   const label = selected ? selected.label : placeholder;
   const needle = query.trim().toLowerCase();
   const filtered = needle ? options.filter((o) => o.label.toLowerCase().includes(needle)) : options;

   useEffect(() => {
     if (!open) return;
     const onPointerDown = (e: PointerEvent) => {
       if (rootRef.current && !rootRef.current.contains(e.target as Node)) setOpen(false);
     };
     document.addEventListener('pointerdown', onPointerDown);
     return () => document.removeEventListener('pointerdown', onPointerDown);
   }, [open]);

   // Seed the active row from the current value each time the panel opens, without
   // resetting it on the re-renders that follow (options are re-created inline by
   // most callers, so depending on them would break arrow-key navigation).
   useEffect(() => {
     if (!open) { setQuery(''); return; }
     setActiveIndex(Math.max(0, options.findIndex((o) => o.value === value)));
     // eslint-disable-next-line react-hooks/exhaustive-deps
   }, [open]);

   useEffect(() => {
     if (!open) return;
     const el = panelRef.current?.children[activeIndex] as HTMLElement | undefined;
     el?.scrollIntoView({ block: 'nearest' });
   }, [activeIndex, open]);

   const choose = (v: string) => { onChange(v); setOpen(false); };

   const onPanelKeyDown = (e: React.KeyboardEvent) => {
     if (e.key === 'ArrowDown') {
       e.preventDefault();
       setActiveIndex((i) => Math.min(filtered.length - 1, i + 1));
     } else if (e.key === 'ArrowUp') {
       e.preventDefault();
       setActiveIndex((i) => Math.max(0, i - 1));
     } else if (e.key === 'Home') {
       e.preventDefault();
       setActiveIndex(0);
     } else if (e.key === 'End') {
       e.preventDefault();
       setActiveIndex(filtered.length - 1);
     } else if (e.key === 'Enter') {
       e.preventDefault();
       if (filtered[activeIndex]) choose(filtered[activeIndex].value);
       else if (filtered.length === 1) choose(filtered[0].value);
     } else if (e.key === 'Escape') {
       setOpen(false);
     }
   };

   const onKeyDown = (e: React.KeyboardEvent) => {
     if (e.key === 'ArrowDown') {
       e.preventDefault();
       if (!open) setOpen(true);
       else setActiveIndex((i) => Math.min(filtered.length - 1, i + 1));
     } else if (e.key === 'ArrowUp') {
       e.preventDefault();
       setActiveIndex((i) => Math.max(0, i - 1));
     } else if (e.key === 'Home') {
       e.preventDefault();
       setActiveIndex(0);
     } else if (e.key === 'End') {
       e.preventDefault();
       setActiveIndex(filtered.length - 1);
     } else if (e.key === 'Enter' || e.key === ' ') {
       e.preventDefault();
       if (open && filtered[activeIndex]) choose(filtered[activeIndex].value);
       else setOpen(true);
     } else if (e.key === 'Escape') {
       setOpen(false);
     }
   };

   return (
     <div ref={rootRef} className={`relative ${className}`}>
       <button
         type="button"
         id={id}
         disabled={disabled}
         onClick={() => setOpen((o) => !o)}
         onKeyDown={onKeyDown}
         aria-haspopup="listbox"
         aria-expanded={open}
         aria-label={ariaLabel}
         className={
           triggerClassName ||
           'aur-input flex min-h-[44px] w-full items-center justify-between gap-2 rounded-xl px-3 py-2.5 text-left text-sm disabled:opacity-50'
         }
         style={renderTrigger ? undefined : { color: selected ? T.charcoal : C.faint }}
       >
         {renderTrigger ? (
           renderTrigger({ open, label })
         ) : (
           <>
             <span className="truncate">{label}</span>
             <I.ChevronDown size={14} className={`shrink-0 transition-transform ${open ? 'rotate-180' : ''}`} />
           </>
         )}
       </button>
       {open && (
         <div
           className={`absolute left-0 right-0 top-full z-50 mt-1 rounded-2xl bg-lumina-card p-1 shadow-xl ring-1 ring-lumina-border ${panelClassName}`}
           onKeyDown={onPanelKeyDown}
         >
           <div className="sticky top-0 z-10 p-1 pb-1.5" style={{ background: 'hsl(var(--lumina-card))' }}>
             <div className="relative">
               <I.Search size={14} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-lumina-muted-foreground" />
               <input
                 autoFocus
                 type="search"
                 value={query}
                 onChange={(e) => { setQuery(e.target.value); setActiveIndex(0); }}
                 placeholder="Search…"
                 aria-label={ariaLabel ? `Search ${ariaLabel}` : 'Search options'}
                 className="aur-input w-full rounded-xl py-2 pl-8 pr-3 text-sm outline-none"
               />
             </div>
           </div>
           <div ref={panelRef} role="listbox" aria-label={ariaLabel} className="max-h-60 overflow-y-auto">
             {options.length === 0 ? (
               <p className="px-3 py-2 text-xs text-lumina-muted-foreground">{emptyText}</p>
             ) : filtered.length === 0 ? (
               <p className="px-3 py-2 text-xs text-lumina-muted-foreground">No matches.</p>
             ) : (
               filtered.map((o, i) => {
                 const isSelected = o.value === value;
                 return (
                   <button
                     key={o.value === '' ? '__all__' : o.value}
                     type="button"
                     role="option"
                     aria-selected={isSelected}
                     onMouseEnter={() => setActiveIndex(i)}
                     onClick={() => choose(o.value)}
                     /* Concentric inset (Rule 4): outer 16px − 4px panel padding = 12px. */
                     className={`flex w-full items-center justify-between gap-2 px-3 py-2 text-left text-sm rounded-xl ${
                       i === activeIndex ? 'bg-lumina-primary/10' : ''
                     }`}
                     style={{ color: 'hsl(var(--lumina-foreground))' }}
                   >
                     <span className="truncate">{o.label}</span>
                     {isSelected && <I.Check size={14} className="shrink-0 text-lumina-primary" />}
                   </button>
                 );
               })
             )}
           </div>
         </div>
       )}
     </div>
   );
 };

 // GeoLocateButton — reverse-geocode via Nominatim (reference line 534).
 export const GeoLocateButton: React.FC<{
   onResolve: (loc: { state: string; district: string; city: string }) => void;
 }> = ({ onResolve }) => {
   const [status, setStatus] = useState<'idle' | 'locating' | 'done' | 'error'>('idle');
   const [msg, setMsg] = useState('');
   function locate() {
     if (!navigator.geolocation) {
       setStatus('error');
       setMsg('Geolocation is not supported on this device.');
       return;
     }
     setStatus('locating');
     setMsg('');
     navigator.geolocation.getCurrentPosition(
       async (pos) => {
         try {
           const { latitude, longitude } = pos.coords;
           const res = await fetch(
             `https://nominatim.openstreetmap.org/reverse?format=json&lat=${latitude}&lon=${longitude}&zoom=10&addressdetails=1`,
           );
           const data = await res.json();
           const addr = data.address || {};
           const matchedState = INDIA_STATES.find(
             (s) => s.toLowerCase() === String(addr.state || '').toLowerCase(),
           );
           onResolve({
             state: matchedState || addr.state || '',
             district: addr.state_district || addr.county || '',
             city: addr.city || addr.town || addr.village || addr.county || '',
           });
           setStatus('done');
           setMsg('Location detected — review and save below.');
         } catch {
           setStatus('error');
           setMsg('Could not resolve your location automatically. Please select manually.');
         }
       },
       () => {
         setStatus('error');
         setMsg('Location permission denied — you can select your location manually below.');
       },
       { timeout: 10000 },
     );
   }
   return (
     <div className="flex items-center gap-3 flex-wrap pb-1">
        <Btn
          variant="outline"
          tone="trust"
          className="!text-xs"
          onClick={locate}
          disabled={status === 'locating'}
        >
         <I.MapPin size={12} className="inline mr-1" />
         {status === 'locating' ? 'Locating…' : 'Use my current location'}
       </Btn>
       {msg && (
         <span className="text-xs" style={{ color: status === 'error' ? C.danger : T.jade }}>
           {msg}
         </span>
       )}
     </div>
   );
 };
 
 // ChatInput — message composer (reference line 937). `disabled` blocks a second
 // send while the mutation is in flight (double-submit guard) so rapid Enter
 // cannot fire repeated POSTs.
 export const ChatInput: React.FC<{ onSend: (text: string) => void; disabled?: boolean }> = ({ onSend, disabled = false }) => {
   const [v, setV] = useState('');
   function send() {
     if (disabled) return;
     if (v.trim()) {
       onSend(v);
       setV('');
     }
   }
   return (
     <div className="flex gap-2">
       <TInput
         size="sm"
         value={v}
         onChange={(e) => setV(e.target.value)}
         placeholder="Type a message…"
         className="flex-1"
         disabled={disabled}
         onKeyDown={(e) => {
           if (e.key === 'Enter' && v.trim()) send();
         }}
       />
       <button
         onClick={send}
         disabled={disabled}
         className="rounded-xl px-3 disabled:opacity-50"
         style={{ background: T.action }}
       >
         <I.Send size={14} color="#fff" />
       </button>
     </div>
   );
 };

// ─── Phase C additions (landing/search/cutoff/analytics pages) ───────────────

// Skeleton — loading placeholder shimmer.
export const Skeleton: React.FC<{ className?: string }> = ({ className = '' }) => (
  <div
    className={`rounded-md bg-lumina-muted/70 ${className}`}
  />
);

// EmptyState — friendly empty/error placeholder with optional icon + action.
export const EmptyState: React.FC<{
  title: string;
  description?: string;
  icon?: React.ReactNode;
  action?: React.ReactNode;
}> = ({ title, description, icon, action }) => (
  <Card className="px-4 py-6 text-center sm:p-8">
    {icon && (
      <div className="mx-auto mb-4 flex h-10 w-10 items-center justify-center rounded-xl bg-emerald-50 text-emerald-700 dark:bg-emerald-950/40 dark:text-emerald-300">
        {icon}
      </div>
    )}
    <p className="font-medium text-lumina-foreground">{title}</p>
    {description && (
      <p className="mx-auto mt-1.5 max-w-sm text-sm text-lumina-muted-foreground">{description}</p>
    )}
    {action && <div className="mt-5 flex justify-center">{action}</div>}
  </Card>
);

// SectionHeader — section title with an optional subtitle and "View all" link
// (landing page). subtitle and viewAllLabel are optional, so existing callers
// that pass only title/onViewAll are unaffected.
export const SectionHeader: React.FC<{
  title: string;
  subtitle?: string;
  viewAllLabel?: string;
  onViewAll?: () => void;
}> = ({ title, subtitle, viewAllLabel = 'View all →', onViewAll }) => (
  <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2 mb-4">
    <div>
      <h2 className="font-display text-2xl font-medium tracking-tight" style={{ color: T.ink }}>{title}</h2>
      {subtitle && (
        <p className="text-sm mt-0.5" style={{ color: T.muted }}>{subtitle}</p>
      )}
    </div>
    {onViewAll && (
      <button
        onClick={onViewAll}
        className="text-sm font-medium underline-offset-4 hover:underline"
        style={{ color: T.trust }}
      >
        {viewAllLabel}
      </button>
    )}
  </div>
);

// CardRail — horizontal snap-scroll rail of cards (landing page).
export const CardRail: React.FC<{ children: React.ReactNode }> = ({ children }) => (
  <div className="flex gap-4 overflow-x-auto px-4 sm:px-5 lg:px-6 max-w-6xl mx-auto pb-3 snap-x">
    {children}
  </div>
);

// StatCard — analytics stat tile with an accent-colored icon.
export const StatCard: React.FC<{
  label: string;
  /** A number counts up to its new figure (number-counter primitive); any
   * other node renders as before. */
  value: React.ReactNode;
  icon?: React.ReactNode;
  accent?: string;
  hint?: string;
  info?: React.ReactNode;
}> = ({ label, value, icon, accent, hint, info }) => (
  <Card className="p-3.5 sm:p-4" spotlight>
    <div className="flex items-start justify-between">
      <div>
        <div className="flex items-center gap-1">
          <p className="text-xs font-medium" style={{ color: C.body }}>{label}</p>
          {info}
        </div>
        <p className="text-2xl font-extrabold mt-1 tabular-nums" style={{ color: T.ink }}>
          {typeof value === 'number' ? <AnimatedNumber value={value} /> : value}
        </p>
        {hint && <p className="text-[11px] mt-1" style={{ color: C.muted }}>{hint}</p>}
      </div>
      {icon && (
        <div
          className="w-9 h-9 rounded-lg flex items-center justify-center shrink-0"
          style={{ background: accent ? `${accent}14` : `${T.trust}14`, color: accent || T.trust }}
        >
          {icon}
        </div>
      )}
    </div>
  </Card>
);

// ExpandableDescription — clamps long text to N lines with a show more/less
// toggle (college detail eligibility + review cards).
export const ExpandableDescription: React.FC<{
  text: string;
  lines?: number;
  className?: string;
}> = ({ text, lines = 2, className = '' }) => {
  const [expanded, setExpanded] = useState(false);
  const clampStyle: React.CSSProperties = {
    display: '-webkit-box',
    WebkitLineClamp: lines,
    WebkitBoxOrient: 'vertical',
    overflow: 'hidden',
  };
  return (
    <div className={className}>
      <p className="text-xs leading-relaxed" style={{ ...clampStyle, ...(expanded ? {} : clampStyle) }}>
        {text}
      </p>
      <button
        onClick={() => setExpanded(!expanded)}
        className="text-[11px] font-medium mt-1 hover:underline"
        style={{ color: T.trust }}
      >
        {expanded ? 'Show less' : 'Show more'}
      </button>
    </div>
  );
};

// ActionGroup — a responsive button cluster (mobile-responsive plan §1): stacks
// full-width on phones, becomes a horizontal row from md up. Add a `right` prop
// to align the cluster to the right edge on desktop.
export const ActionGroup: React.FC<{
  right?: boolean;
  className?: string;
  children: React.ReactNode;
}> = ({ right, className = '', children }) => (
  <div className={`aur-action-group ${right ? 'md:justify-end' : ''} ${className}`}>{children}</div>
);

 // Inline help primitive barrel re-export (user-directed 2026-09-30).
 // Placed last so the Modal binding above is defined before info-button resolves.
 export { InfoButton } from './info-button';
 export type { HelpEntry, HelpImpact } from './info-button';
 export { FriendlyError } from './friendly-error';
 export type { FriendlyErrorProps } from './friendly-error';
