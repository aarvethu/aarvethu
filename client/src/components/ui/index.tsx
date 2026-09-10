 // Shared UI components — ported from reference lines 488–506.
 // Phase 0 §0.10: theme override applied — sand→white, borders→cool gray.
 import React, { useState } from 'react';
 import { T, C } from '@/lib/tokens';
 import { I } from './icons';
 import { INDIA_STATES } from '@/lib/india';
 
 // DemoTag — "Demo / Sandbox" badge. Unchanged from reference.
 export const DemoTag: React.FC = () => (
   <span
     className="inline-flex items-center gap-1 text-[10px] font-bold uppercase tracking-wide px-2 py-0.5 rounded-full"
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
 export const Card: React.FC<{
   className?: string;
   style?: React.CSSProperties;
   onClick?: () => void;
   children: React.ReactNode;
 }> = ({ className = '', style, onClick, children }) => (
   <div className={`rounded-2xl ${className}`} style={{ background: '#fff', border: `1px solid ${C.border}`, ...style }} onClick={onClick}>
     {children}
   </div>
 );
 
 // Btn — primary CTA. Reference tones: jade, copper, midnight, danger.
 type Tone = 'jade' | 'copper' | 'midnight' | 'danger';
 type Variant = 'solid' | 'outline' | 'ghost';
 
 const toneMap: Record<Tone, string> = {
   jade: T.jade,
   copper: T.copper,
   midnight: T.midnight,
   danger: C.danger,
 };
 
 export const Btn: React.FC<{
   tone?: Tone;
   variant?: Variant;
   className?: string;
   onClick?: () => void;
   disabled?: boolean;
   children: React.ReactNode;
 }> = ({ tone = 'jade', variant = 'solid', className = '', onClick, disabled, children }) => {
   const bg = toneMap[tone] || '#fff';
   const style: React.CSSProperties =
     variant === 'solid'
       ? { background: bg, color: '#fff' }
       : variant === 'outline'
         ? { background: 'transparent', color: bg, border: `1px solid ${bg}` }
         : { background: C.bubble, color: T.charcoal };
   return (
     <button
       className={`text-sm font-semibold rounded-xl px-4 py-2 transition-opacity hover:opacity-90 disabled:opacity-40 ${className}`}
       style={style}
       onClick={onClick}
       disabled={disabled}
     >
       {children}
     </button>
   );
 };
 
 // Modal — overlay dialog. Reference lines 497–501.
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
         className={`rounded-2xl w-full ${wide ? 'max-w-2xl' : 'max-w-md'} max-h-[90vh] overflow-y-auto`}
         style={{ background: '#fff' }}
         onClick={(e) => e.stopPropagation()}
       >
         <div
           className="flex items-center justify-between px-5 py-4 border-b sticky top-0"
           style={{ background: '#fff', borderColor: C.border }}
         >
           <p className="font-bold text-sm" style={{ color: T.midnight }}>
             {title}
           </p>
           <button onClick={onClose}>
             <I.X size={18} color={C.muted} />
           </button>
         </div>
         <div className="p-5">{children}</div>
       </div>
     </div>
   );
 };
 
 // Field — labeled form field wrapper.
 export const Field: React.FC<{ label?: string; children: React.ReactNode }> = ({ label, children }) => (
   <div>
     {label && (
       <label className="text-xs font-medium block mb-1" style={{ color: C.body }}>
         {label}
       </label>
     )}
     {children}
   </div>
 );
 
 // TInput — text input. Reference: background T.sand, border #e4ddc9.
 // Phase 0 §0.10: background white, border cool gray.
 export const TInput: React.FC<React.InputHTMLAttributes<HTMLInputElement>> = (props) => (
   <input
     className="w-full rounded-xl px-3 py-2.5 text-sm outline-none"
     style={{ background: T.sand, color: T.charcoal, border: `1px solid ${C.border}` }}
     {...props}
   />
 );
 
 // TSelect — select dropdown.
 export const TSelect: React.FC<React.SelectHTMLAttributes<HTMLSelectElement>> = ({ children, ...props }) => (
   <select
     className="w-full rounded-xl px-3 py-2.5 text-sm outline-none"
     style={{ background: T.sand, color: T.charcoal, border: `1px solid ${C.border}` }}
     {...props}
   >
     {children}
   </select>
 );
 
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
   options: SelectOption[];
   value?: string;
   onChange: (v: string) => void;
   placeholder?: string;
   disabled?: boolean;
   emptyText?: string;
 }> = ({ options, value, onChange, placeholder = 'Search…', disabled = false, emptyText = 'No options available yet.' }) => {
   const [open, setOpen] = useState(false);
   const [q, setQ] = useState('');
   const selected = options.find((o) => o.value === value);
   const filtered = options.filter((o) => o.label.toLowerCase().includes(q.toLowerCase()));
   return (
     <div className="relative">
       <button
         type="button"
         disabled={disabled}
         onClick={() => setOpen(!open)}
         className="w-full rounded-xl px-3 py-2.5 text-sm text-left flex items-center justify-between disabled:opacity-50"
         style={{
           background: T.sand,
           color: selected ? T.charcoal : C.faint,
           border: `1px solid ${C.border}`,
         }}
       >
         {selected ? selected.label : placeholder}
         <I.ArrowR size={13} style={{ transform: open ? 'rotate(90deg)' : 'rotate(0deg)' }} />
       </button>
       {open && (
         <div
           className="absolute z-20 mt-1 w-full rounded-xl shadow-2xl max-h-56 overflow-y-auto"
           style={{ background: '#fff', border: `1px solid ${C.border}` }}
         >
           <div className="p-2 sticky top-0" style={{ background: '#fff' }}>
             <TInput autoFocus value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search…" />
           </div>
           {options.length === 0 ? (
             <p className="text-xs px-3 py-3" style={{ color: C.faint }}>
               {emptyText}
             </p>
           ) : filtered.length === 0 ? (
             <p className="text-xs px-3 py-3" style={{ color: C.faint }}>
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
                 className="w-full text-left px-3 py-2 text-sm hover:opacity-80"
                 style={{ color: T.charcoal, background: o.value === value ? T.sand : 'transparent' }}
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
         tone="jade"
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
 
 // ChatInput — message composer (reference line 937).
 export const ChatInput: React.FC<{ onSend: (text: string) => void }> = ({ onSend }) => {
   const [v, setV] = useState('');
   function send() {
     if (v.trim()) {
       onSend(v);
       setV('');
     }
   }
   return (
     <div className="flex gap-2">
       <TInput
         value={v}
         onChange={(e) => setV(e.target.value)}
         placeholder="Type a message…"
         className="flex-1 !py-2 !text-xs"
         onKeyDown={(e) => {
           if (e.key === 'Enter' && v.trim()) send();
         }}
       />
       <button
         onClick={send}
         className="rounded-xl px-3"
         style={{ background: T.jade }}
       >
         <I.Send size={14} color="#fff" />
       </button>
     </div>
   );
 };

(End of file - total 336 lines)