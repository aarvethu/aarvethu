import { useId, type ReactNode, type SVGProps } from 'react';

export type IllustrativeIconProps = SVGProps<SVGSVGElement> & { name: string; size?: number | string; fallback?: ReactNode };

const MOTIFS: Record<string, string> = {
  Shield: 'shield', ShieldCheck: 'shield', BadgeCheck: 'shield', CheckCircle: 'shield', Lock: 'lock',
  Building: 'college', Landmark: 'college', Home: 'college', GraduationCap: 'cap',
  BookOpen: 'book', File: 'document', Clipboard: 'document', Mail: 'mail',
  Chat: 'chat', Users: 'people', UserRound: 'people', Headphones: 'support',
  Wallet: 'wallet', Card: 'wallet', IndianRupee: 'wallet', Briefcase: 'case',
  Columns: 'compare', Layers: 'compare', BarChart: 'chart', TrendingUp: 'chart', Trend: 'chart',
  Search: 'search', Globe: 'globe', Rocket: 'rocket', MapPin: 'pin', Heart: 'heart',
  Star: 'star', Award: 'award', Calendar: 'calendar', Lightbulb: 'bulb',
  Stethoscope: 'medical', Sprout: 'leaf', Scale: 'scale', Settings: 'gear',
};

/** Hand-drawn, layered SVG objects. The gradients add bevels, not a background. */
export function IllustrativeIcon({ name, size = 24, fallback, className = '', ...props }: IllustrativeIconProps) {
  const id = useId().replace(/:/g, '');
  const body = `url(#${id}-body)`;
  const light = `url(#${id}-light)`;
  const mint = `url(#${id}-mint)`;
  const motif = MOTIFS[name] ?? name;
  let art: ReactNode;
  switch (motif) {
    case 'shield': art = <><path className="pi-edge" d="M32 7 53 15v18c0 13-12 22-21 26C23 55 11 46 11 33V15Z"/><path fill={mint} d="M30 5 51 13v18c0 13-12 22-21 26C21 53 9 44 9 31V13Z"/><path className="pi-green-stroke" d="m20 29 7 7 15-16"/><path className="pi-shine" d="m15 18 15-6"/></>; break;
    case 'lock': art = <><path className="pi-blue-stroke" d="M20 29V19a12 12 0 0 1 24 0v10"/><rect className="pi-edge" x="15" y="26" width="37" height="31" rx="7"/><rect fill={body} x="11" y="22" width="37" height="31" rx="7"/><circle className="pi-paper" cx="30" cy="35" r="4"/><path className="pi-paper-stroke" d="M30 38v6"/><path className="pi-shine" d="M18 28h12"/></>; break;
    case 'college': art = <><path className="pi-edge" d="m7 24 27-15 25 15v6H7Z"/><path fill={body} d="M5 20 30 6l25 14v6H5Z"/><rect fill={light} x="10" y="27" width="40" height="24" rx="2"/>{[15,28,41].map(x => <rect key={x} fill={body} x={x} y="28" width="6" height="23" rx="1"/>)}<path className="pi-edge" d="M8 51h46v7H8Z"/><path fill={body} d="M5 48h46v7H5Z"/><circle className="pi-paper" cx="30" cy="17" r="3"/></>; break;
    case 'cap': art = <><path className="pi-edge" d="m5 25 28-15 28 15-28 15Z"/><path fill={body} d="m3 21 28-15 28 15-28 15Z"/><path className="pi-edge" d="M15 31v13c9 11 26 11 35 0V31L32 41Z"/><path fill={body} d="M12 28v13c9 11 26 11 35 0V28L30 37Z"/><path className="pi-gold-stroke" d="m31 21 24 6v20"/><circle className="pi-gold" cx="55" cy="49" r="4"/><path className="pi-shine" d="m15 20 15-8"/></>; break;
    case 'book': art = <><path className="pi-edge" d="M7 15q14-5 27 3 12-8 25-3v39q-14-4-25 2-13-6-27-2Z"/><path fill={light} d="M4 10q14-5 27 3 12-8 25-3v39q-14-4-25 2-13-6-27-2Z"/><path className="pi-blue-stroke" d="M31 14v37M11 21l12 2m-12 7 12 2m17-9 10-2m-10 11 10-2"/><path className="pi-gold" d="M39 8v18l5-4 5 2V6Z"/></>; break;
    case 'document': art = <><rect className="pi-edge" x="16" y="11" width="37" height="47" rx="5"/><rect fill={light} x="11" y="6" width="37" height="47" rx="5"/><rect fill={body} x="20" y="4" width="19" height="9" rx="3"/><path className="pi-blue-stroke" d="M19 22h19M19 30h12M19 38h8"/><circle fill={mint} cx="44" cy="44" r="13"/><path className="pi-green-stroke" d="m38 44 4 4 8-9"/></>; break;
    case 'mail': art = <><rect className="pi-edge" x="8" y="18" width="49" height="34" rx="6"/><rect fill={light} x="4" y="13" width="49" height="34" rx="6"/><path fill={body} d="m5 15 24 19 23-19Z"/><path className="pi-blue-stroke" d="m5 45 16-15m31 15L37 30"/><path className="pi-shine" d="M12 17h15"/></>; break;
    case 'chat': art = <><path className="pi-edge" d="M14 13h34a10 10 0 0 1 10 10v19a10 10 0 0 1-10 10H28L14 60V49a10 10 0 0 1-10-10V23a10 10 0 0 1 10-10Z"/><path fill={body} d="M12 8h34a10 10 0 0 1 10 10v19a10 10 0 0 1-10 10H26L12 55V44A10 10 0 0 1 2 34V18A10 10 0 0 1 12 8Z"/>{[17,29,41].map(x => <circle key={x} className="pi-paper" cx={x} cy="28" r="3"/>)}<path className="pi-shine" d="M12 14h17"/></>; break;
    case 'people': art = <><circle fill={mint} cx="46" cy="21" r="9"/><path className="pi-green" d="M34 48v-8a12 12 0 0 1 24 0v8Z"/><circle className="pi-edge" cx="26" cy="20" r="11"/><circle fill={light} cx="23" cy="17" r="11"/><path className="pi-edge" d="M8 56V43a18 18 0 0 1 36 0v13Z"/><path fill={body} d="M4 52V39a18 18 0 0 1 36 0v13Z"/><path className="pi-shine" d="M12 39q4-7 9-7"/></>; break;
    case 'support': art = <><path className="pi-edge-stroke" d="M10 36V27a22 22 0 0 1 44 0v15"/><path className="pi-blue-stroke" strokeWidth="7" d="M7 33v-9a22 22 0 0 1 44 0v15"/><rect fill={body} x="3" y="27" width="13" height="23" rx="6"/><rect fill={body} x="43" y="27" width="13" height="23" rx="6"/><path className="pi-blue-stroke" d="M49 48q0 9-17 9"/><rect fill={mint} x="24" y="52" width="13" height="7" rx="3"/><path className="pi-shine" d="M8 33v10"/></>; break;
    case 'wallet': case 'case': art = <><path className="pi-blue-stroke" d="M22 16V9h20v7"/><rect className="pi-edge" x="8" y="21" width="49" height="34" rx="6"/><rect fill={body} x="4" y="16" width="49" height="34" rx="6"/><path className="pi-shine" d="M10 22h22"/><rect fill={light} x="35" y="29" width="21" height="13" rx="4"/><circle className="pi-blue" cx="43" cy="35" r="2.5"/></>; break;
    case 'compare': art = <><rect className="pi-edge" x="7" y="10" width="23" height="45" rx="4"/><rect fill={body} x="3" y="6" width="23" height="45" rx="4"/><rect className="pi-green" x="37" y="16" width="23" height="42" rx="4"/><rect fill={mint} x="33" y="12" width="23" height="42" rx="4"/><path className="pi-paper-stroke" d="M10 19h9m-9 9h9m-9 9h9"/><path className="pi-green-stroke" d="M40 24h9m-9 9h9m-9 9h9"/></>; break;
    case 'chart': art = <><path className="pi-blue-stroke" d="M7 8v46h49"/><rect className="pi-green" x="16" y="33" width="9" height="18" rx="2"/><rect fill={mint} x="13" y="30" width="9" height="18" rx="2"/><rect className="pi-edge" x="31" y="23" width="9" height="28" rx="2"/><rect fill={body} x="28" y="20" width="9" height="28" rx="2"/><rect className="pi-gold-deep" x="46" y="12" width="9" height="39" rx="2"/><rect className="pi-gold" x="43" y="9" width="9" height="39" rx="2"/></>; break;
    case 'search': art = <><path className="pi-edge-stroke" strokeWidth="9" d="m39 39 17 17"/><path className="pi-blue-stroke" strokeWidth="8" d="m36 36 17 17"/><circle className="pi-edge" cx="27" cy="27" r="21"/><circle fill={body} cx="24" cy="23" r="21"/><circle fill={light} cx="24" cy="23" r="14"/><path className="pi-shine" d="M16 24q-2-9 8-10"/></>; break;
    case 'pin': art = <><path className="pi-edge" d="M52 23c0 16-20 36-20 36S12 39 12 23a20 20 0 0 1 40 0Z"/><path fill={body} d="M48 19c0 16-20 36-20 36S8 35 8 19a20 20 0 0 1 40 0Z"/><circle fill={light} cx="28" cy="20" r="8"/><path className="pi-shine" d="M15 17q1-8 9-10"/></>; break;
    case 'heart': art = <><path className="pi-green" d="M33 58 9 34C-3 20 17 5 33 21 49 5 69 20 57 34Z"/><path fill={mint} d="M30 53 6 29C-6 15 14 0 30 16 46 0 66 15 54 29Z"/><path className="pi-shine" d="M12 15q5-5 11 1"/></>; break;
    case 'star': case 'award': art = <>{motif==='award' && <path fill={body} d="m19 33-6 25 16-8 13 8-4-25Z"/>}<path className="pi-gold-deep" d="m34 6 8 16 18 3-13 13 3 18-16-9-16 9 3-18L8 25l18-3Z"/><path className="pi-gold" d="m30 2 8 16 18 3-13 13 3 18-16-9-16 9 3-18L4 21l18-3Z"/><path className="pi-shine" d="m25 21 5-10"/></>; break;
    case 'calendar': art = <><rect className="pi-edge" x="10" y="15" width="47" height="42" rx="5"/><rect fill={light} x="6" y="10" width="47" height="42" rx="5"/><path fill={body} d="M11 10h37a5 5 0 0 1 5 5v9H6v-9a5 5 0 0 1 5-5Z"/><path className="pi-blue-stroke" d="M17 4v12M42 4v12M15 33h7m10 0h7m-24 9h7m10 0h7"/></>; break;
    case 'leaf': art = <><path className="pi-green" d="M31 51C6 54 1 34 6 12c24 0 44 10 39 29Z"/><path fill={mint} d="M28 47C3 50-2 30 3 8c24 0 44 10 39 29Z"/><path className="pi-green-stroke" d="m13 19 30 35m-16-20 1-12m-1 12-13-1"/></>; break;
    case 'medical': art = <><rect className="pi-edge" x="10" y="13" width="47" height="43" rx="9"/><rect fill={light} x="6" y="9" width="47" height="43" rx="9"/><path fill={body} d="M24 18h11v10h10v11H35v10H24V39H14V28h10Z"/></>; break;
    case 'globe': art = <><circle className="pi-edge" cx="34" cy="34" r="25"/><circle fill={body} cx="30" cy="30" r="25"/><ellipse className="pi-paper-stroke" cx="30" cy="30" rx="12" ry="25"/><path className="pi-paper-stroke" d="M6 23h48M6 37h48"/><path className="pi-shine" d="M13 17q4-5 9-6"/></>; break;
    case 'rocket': art = <><path className="pi-gold" d="m19 38-8 18 18-8Z"/><path className="pi-edge" d="M24 46 16 34C28 9 41 7 57 8c1 16-1 29-26 41Z"/><path fill={light} d="M20 42 12 30C24 5 37 3 53 4c1 16-1 29-26 41Z"/><circle fill={body} cx="38" cy="19" r="7"/><path fill={body} d="m13 26-9 2-3 13 15-3m14 5-2 15 13-3 2-9Z"/></>; break;
    case 'bulb': art = <><path className="pi-gold-deep" d="M21 45c0-13-11-15-11-27a20 20 0 0 1 40 0c0 12-11 14-11 27Z"/><path className="pi-gold" d="M18 42C18 29 7 27 7 15a20 20 0 0 1 40 0c0 12-11 14-11 27Z"/><path className="pi-blue-stroke" d="M19 48h16m-13 7h10"/><path className="pi-shine" d="M15 16q1-7 8-9"/></>; break;
    case 'gear': art = <><path className="pi-edge" d="m24 8 16 0 2 8 8 2 8 14-6 6 2 8-14 8-6-6-8 2-14-8 2-8-6-6 8-14 8-2Z"/><path fill={body} d="m20 4 16 0 2 8 8 2 8 14-6 6 2 8-14 8-6-6-8 2-14-8 2-8-6-6 8-14 8-2Z"/><circle fill={light} cx="28" cy="27" r="10"/></>; break;
    case 'scale': art = <><path className="pi-blue-stroke" d="M31 7v45M13 17h36M20 54h23"/><path fill={mint} d="m14 19-10 21h20Zm33 0L37 40h20Z"/><path className="pi-green-stroke" d="M4 41q10 9 20 0m13 0q10 9 20 0"/><circle className="pi-gold" cx="31" cy="14" r="5"/></>; break;
    default: return <svg {...props} width={size} height={size} viewBox="0 0 28 28" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className={`public-icon public-icon-tool ${className}`} aria-hidden={props['aria-label'] ? undefined : true}><g className="pi-tool-depth" transform="translate(3 3)">{fallback}</g><g transform="translate(1 1)">{fallback}</g></svg>;
  }
  return <svg {...props} width={size} height={size} viewBox="-2 -2 68 68" fill="none" className={`public-icon public-icon-object ${className}`} role={props['aria-label'] ? 'img' : undefined} aria-hidden={props['aria-label'] ? undefined : true}>
    <defs>
      <linearGradient id={`${id}-body`} x1="0" y1="0" x2="1" y2="1"><stop className="pi-stop-sky"/><stop offset="0.4" className="pi-stop-blue"/><stop offset="1" className="pi-stop-deep"/></linearGradient>
      <linearGradient id={`${id}-light`} x1="0" y1="0" x2="1" y2="1"><stop className="pi-stop-paper"/><stop offset="1" className="pi-stop-sky"/></linearGradient>
      <linearGradient id={`${id}-mint`} x1="0" y1="0" x2="1" y2="1"><stop className="pi-stop-paper"/><stop offset="0.4" className="pi-stop-mint"/><stop offset="1" className="pi-stop-green"/></linearGradient>
    </defs>
    <g strokeLinecap="round" strokeLinejoin="round">{art}</g>
  </svg>;
}