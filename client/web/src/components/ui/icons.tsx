 'use client';
 // icons.tsx — ported from reference lines 24–70.
 // Each icon is a function component preserving exact stroke, viewBox, and path data.
 import React from 'react';
 import { PublicIconContext } from '@/components/editorial/icon-context';
 import { IllustrativeIcon } from '@/components/editorial/illustrative-icon';
 const IconNameContext = React.createContext('');
 
  type IconProps = {
    size?: number;
    color?: string;
    fill?: string;
    stroke?: string;
    className?: string;
    style?: React.CSSProperties;
  };

  const Icon: React.FC<IconProps & { path: React.ReactNode }> = ({ path, size = 16, color = 'currentColor', fill = 'none', stroke, ...rest }) => {
    const publicStyle = React.useContext(PublicIconContext);
    const name = React.useContext(IconNameContext);
    const brandMark = ['Linkedin', 'Twitter', 'Instagram', 'Youtube'].includes(name);
    if (publicStyle && !brandMark) return <IllustrativeIcon name={name} size={size} fallback={path} color={color} {...rest} />;
    return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill={fill} stroke={stroke !== undefined ? stroke : color} strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" {...rest}>
      {path}
    </svg>
  );
  };
 
 const BaseIcons = {
   Search: (p: IconProps) => <Icon {...p} path={<><circle cx="11" cy="11" r="8" /><path d="m21 21-4.3-4.3" /></>} />,
   MapPin: (p: IconProps) => <Icon {...p} path={<><path d="M20 10c0 6-8 12-8 12s-8-6-8-12a8 8 0 0 1 16 0Z" /><circle cx="12" cy="10" r="3" /></>} />,
   Shield: (p: IconProps) => <Icon {...p} path={<><path d="M20 13c0 5-3.5 7.5-8 9-4.5-1.5-8-4-8-9V6l8-3 8 3Z" /><path d="m9 12 2 2 4-4" /></>} />,
   ArrowR: (p: IconProps) => <Icon {...p} path={<><path d="M5 12h14" /><path d="m12 5 7 7-7 7" /></>} />,
   ArrowL: (p: IconProps) => <Icon {...p} path={<><path d="M19 12H5" /><path d="m12 19-7-7 7-7" /></>} />,
   Building: (p: IconProps) => <Icon {...p} path={<><path d="M6 22V4a1 1 0 0 1 1-1h6a1 1 0 0 1 1 1v18" /><path d="M14 9h5a1 1 0 0 1 1 1v12" /><path d="M10 6h.01M10 10h.01M10 14h.01M10 18h.01" /></>} />,
   Menu: (p: IconProps) => <Icon {...p} path={<path d="M4 12h16M4 6h16M4 18h16" />} />,
   X: (p: IconProps) => <Icon {...p} path={<path d="M18 6 6 18M6 6l12 12" />} />,
   Star: ({ fill, color, size = 13 }: IconProps) => <Icon size={size} color={color} fill={fill} path={<path d="m12 2 3.1 6.3 6.9 1-5 4.9 1.2 6.9L12 17.8 5.8 21.1 7 14.2 2 9.3l6.9-1L12 2Z" />} />,
   Wallet: (p: IconProps) => <Icon {...p} path={<><path d="M21 12V7H5a2 2 0 0 1 0-4h14v4" /><path d="M3 5v14a2 2 0 0 0 2 2h16v-5" /><path d="M18 12a2 2 0 0 0 0 4h4v-4Z" /></>} />,
   Bell: (p: IconProps) => <Icon {...p} path={<><path d="M6 8a6 6 0 0 1 12 0c0 7 3 9 3 9H3s3-2 3-9" /><path d="M10.3 21a1.9 1.9 0 0 0 3.4 0" /></>} />,
   Chat: (p: IconProps) => <Icon {...p} path={<path d="M21 11.5a8.38 8.38 0 0 1-.9 3.8 8.5 8.5 0 0 1-7.6 4.7 8.38 8.38 0 0 1-3.8-.9L3 21l1.9-5.7a8.38 8.38 0 0 1-.9-3.8 8.5 8.5 0 0 1 4.7-7.6 8.38 8.38 0 0 1 3.8-.9h.5a8.48 8.48 0 0 1 8 8v.5Z" />} />,
   Check: (p: IconProps) => <Icon {...p} path={<path d="M20 6 9 17l-5-5" />} />,
   Info: (p: IconProps) => <Icon {...p} path={<><circle cx="12" cy="12" r="10" /><path d="M12 16v-4M12 8h.01" /></>} />,
   Upload: (p: IconProps) => <Icon {...p} path={<><path d="M12 3v12" /><path d="m7 8 5-5 5 5" /><path d="M5 21h14" /></>} />,
   Download: (p: IconProps) => <Icon {...p} path={<><path d="M12 3v12" /><path d="m7 12 5 5 5-5" /><path d="M5 21h14" /></>} />,
   Users: (p: IconProps) => <Icon {...p} path={<><path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2" /><circle cx="9" cy="7" r="4" /><path d="M22 21v-2a4 4 0 0 0-3-3.87" /><path d="M16 3.13a4 4 0 0 1 0 7.75" /></>} />,
   LogOut: (p: IconProps) => <Icon {...p} path={<><path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4" /><path d="m16 17 5-5-5-5" /><path d="M21 12H9" /></>} />,
   File: (p: IconProps) => <Icon {...p} path={<><path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z" /><path d="M14 2v6h6" /></>} />,
   Trend: (p: IconProps) => <Icon {...p} path={<><path d="m22 7-8.5 8.5-5-5L2 17" /><path d="M16 7h6v6" /></>} />,
   Card: (p: IconProps) => <Icon {...p} path={<><rect x="2" y="5" width="20" height="14" rx="2" /><path d="M2 10h20" /></>} />,
   Rotate: (p: IconProps) => <Icon {...p} path={<><path d="M3 12a9 9 0 1 0 3-6.7" /><path d="M3 3v6h6" /></>} />,
   Send: (p: IconProps) => <Icon {...p} path={<><path d="m22 2-7 20-4-9-9-4Z" /><path d="M22 2 11 13" /></>} />,
   Layers: (p: IconProps) => <Icon {...p} path={<><path d="m12 2 9 5-9 5-9-5 9-5Z" /><path d="m3 12 9 5 9-5" /><path d="m3 17 9 5 9-5" /></>} />,
   Alert: (p: IconProps) => <Icon {...p} path={<><path d="m10.3 3.9-8 14A2 2 0 0 0 4 21h16a2 2 0 0 0 1.7-3l-8-14a2 2 0 0 0-3.4 0Z" /><path d="M12 9v4M12 17h.01" /></>} />,
   Clipboard: (p: IconProps) => <Icon {...p} path={<><rect x="8" y="2" width="8" height="4" rx="1" /><path d="M9 4H6a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V6a2 2 0 0 0-2-2h-3" /><path d="m9 14 2 2 4-4" /></>} />,
   Utensils: (p: IconProps) => <Icon {...p} path={<path d="M3 2v7c0 1 1 2 2 2s2-1 2-2V2M5 12v10M15 2v20M19 2c-1.5 1.5-2 3-2 5s.5 3.5 2 5c1.5-1.5 2-3 2-5s-.5-3.5-2-5Z" />} />,
   Bed: (p: IconProps) => <Icon {...p} path={<><path d="M2 20v-8a2 2 0 0 1 2-2h16a2 2 0 0 1 2 2v8" /><path d="M2 20v2M22 20v2M2 12V8a2 2 0 0 1 2-2h4v6" /></>} />,
   Briefcase: (p: IconProps) => <Icon {...p} path={<><rect x="2" y="7" width="20" height="14" rx="2" /><path d="M16 7V5a2 2 0 0 0-2-2h-4a2 2 0 0 0-2 2v2" /></>} />,
   Rocket: (p: IconProps) => <Icon {...p} path={<><path d="M4.5 16.5c-1.5 1.26-2 5-2 5s3.74-.5 5-2c.71-.84.7-2.13-.09-2.91a2.18 2.18 0 0 0-2.91-.09Z" /><path d="m12 15-3-3a22 22 0 0 1 2-3.95A12.88 12.88 0 0 1 22 2c0 2.72-.78 7.5-6 11a22.35 22.35 0 0 1-4 2Z" /></>} />,
   ShieldCheck: (p: IconProps) => <Icon {...p} path={<><path d="M20 13c0 5-3.5 7.5-8 9-4.5-1.5-8-4-8-9V6l8-3 8 3Z" /><path d="m9 12 2 2 4-4" /></>} />,
   Eye: (p: IconProps) => <Icon {...p} path={<><path d="M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7-10-7-10-7Z" /><circle cx="12" cy="12" r="3" /></>} />,
   TrendingUp: (p: IconProps) => <Icon {...p} path={<><path d="m22 7-8.5 8.5-5-5L2 17" /><path d="M16 7h6v6" /></>} />,
   Filter: (p: IconProps) => <Icon {...p} path={<><path d="M22 3H2l8 9.46V19l4 2v-8.54Z" /></>} />,
   CheckCircle: (p: IconProps) => <Icon {...p} path={<><circle cx="12" cy="12" r="10" /><path d="m8 12 3 3 5-6" /></>} />,
   ChevronDown: (p: IconProps) => <Icon {...p} path={<path d="m6 9 6 6 6-6" />} />,
   Plus: (p: IconProps) => <Icon {...p} path={<path d="M5 12h14M12 5v14" />} />,
   Home: (p: IconProps) => <Icon {...p} path={<><path d="M3 10.5 12 3l9 7.5" /><path d="M5 9.5V21h14V9.5" /></>} />,
   Columns: (p: IconProps) => <Icon {...p} path={<><rect x="3" y="3" width="7" height="18" rx="1" /><rect x="14" y="3" width="7" height="18" rx="1" /></>} />,
   Heart: (p: IconProps) => <Icon {...p} path={<path d="M19 14c1.49-1.46 3-3.21 3-5.5A5.5 5.5 0 0 0 16.5 3c-1.76 0-3 .5-4.5 2-1.5-1.5-2.74-2-4.5-2A5.5 5.5 0 0 0 2 8.5c0 2.29 1.51 4.04 3 5.5l7 7Z" />} />,
    Lock: (p: IconProps) => <Icon {...p} path={<><rect x="3" y="11" width="18" height="11" rx="2" /><path d="M7 11V7a5 5 0 0 1 10 0v4" /></>} />,
    // ─── Landing home ditto #2 icons (doc §6.1c) ─────────────────────────────
    GraduationCap: (p: IconProps) => <Icon {...p} path={<><path d="M22 10 12 5 2 10l10 5 10-5Z" /><path d="M6 12v5c0 1.7 2.7 3 6 3s6-1.3 6-3v-5" /><path d="M22 10v6" /></>} />,
    BookOpen: (p: IconProps) => <Icon {...p} path={<><path d="M2 4h6a4 4 0 0 1 4 4v12a3 3 0 0 0-3-3H2Z" /><path d="M22 4h-6a4 4 0 0 0-4 4v12a3 3 0 0 1 3-3h7Z" /></>} />,
    IndianRupee: (p: IconProps) => <Icon {...p} path={<><path d="M6 3h12" /><path d="M6 8h12" /><path d="m6 13 8.5 8" /><path d="M6 13h3" /><path d="M9 13c6.667 0 6.667-10 0-10" /></>} />,
    BarChart: (p: IconProps) => <Icon {...p} path={<><path d="M3 3v18h18" /><path d="M7 15v-4M12 15V8M17 15v-7" /></>} />,
    Landmark: (p: IconProps) => <Icon {...p} path={<><path d="M3 22h18" /><path d="M6 18v-7M10 18v-7M14 18v-7M18 18v-7" /><path d="m12 2 9 4H3l9-4Z" /></>} />,
    Zap: (p: IconProps) => <Icon {...p} path={<path d="M13 2 3 14h7l-1 8 10-12h-7l1-8Z" />} />,
    Stethoscope: (p: IconProps) => <Icon {...p} path={<><path d="M4 3v6a5 5 0 0 0 5 5h1a5 5 0 0 0 5-5V3" /><path d="M6 3v6" /><path d="M14 3v6" /><path d="M19 11a3 3 0 1 1 0 6 3 3 0 0 1 0-6Z" /><path d="M19 17v2a4 4 0 0 1-4 4h-3" /></>} />,
    Scale: (p: IconProps) => <Icon {...p} path={<><path d="m16 16 3-8 3 8c-.87.65-1.92 1-3 1s-2.13-.35-3-1Z" /><path d="m2 16 3-8 3 8c-.87.65-1.92 1-3 1s-2.13-.35-3-1Z" /><path d="M7 21h10" /><path d="M12 3v18" /><path d="M3 7h2c2 0 5-1 7-2 2 1 5 2 7 2h2" /></>} />,
    Sprout: (p: IconProps) => <Icon {...p} path={<><path d="M7 20h10" /><path d="M12 20v-6" /><path d="M12 14c0-4-3-6-8-6 0 5 3 6 8 6Z" /><path d="M12 11c0-3-2-5-6-5 0 4 2 5 6 5Z" /></>} />,
    Link: (p: IconProps) => <Icon {...p} path={<><path d="M10 13a5 5 0 0 0 7.54.54l3-3a5 5 0 0 0-7.07-7.07l-1.72 1.71" /><path d="M14 11a5 5 0 0 0-7.54-.54l-3 3a5 5 0 0 0 7.07 7.07l1.71-1.71" /></>} />,
    Quote: (p: IconProps) => <Icon {...p} path={<><path d="M3 21c3 0 7-1 7-8V5c0-1.25-.756-2.017-2-2H4c-1.25 0-2 .75-2 1.972V11c0 1.25.75 2 2 2 1 0 1 0 1 1v1c0 1-1 2-2 2s-1 .008-1 1.031V20c0 1 0 1 1 1z" /><path d="M15 21c3 0 7-1 7-8V5c0-1.25-.757-2.017-2-2h-4c-1.25 0-2 .75-2 1.972V11c0 1.25.75 2 2 2h.75c0 2.25.25 4-2.75 4v3c0 1 0 1 1 1z" /></>} />,
    // ─── Student dashboard icons (doc §6.1e) ─────────────────────────────────
    Calendar: (p: IconProps) => <Icon {...p} path={<><rect x="3" y="4" width="18" height="18" rx="2" /><path d="M16 2v4M8 2v4M3 10h18" /></>} />,
    Circle: (p: IconProps) => <Icon {...p} path={<circle cx="12" cy="12" r="9" />} />,
    Tag: (p: IconProps) => <Icon {...p} path={<><path d="M12.586 2.586A2 2 0 0 0 11.172 2H4a2 2 0 0 0-2 2v7.172a2 2 0 0 0 .586 1.414l8.704 8.704a2.426 2.426 0 0 0 3.42 0l6.58-6.58a2.426 2.426 0 0 0 0-3.42z" /><circle cx="7.5" cy="7.5" r=".5" fill="currentColor" /></>} />,
    PieChart: (p: IconProps) => <Icon {...p} path={<><path d="M21.21 15.89A10 10 0 1 1 8 2.83" /><path d="M22 12A10 10 0 0 0 12 2v10z" /></>} />,
    // ─── Student search icons (doc §6.1f) ─────────────────────────────────────
    Grid: (p: IconProps) => <Icon {...p} path={<><rect x="3" y="3" width="7" height="7" rx="1" /><rect x="14" y="3" width="7" height="7" rx="1" /><rect x="14" y="14" width="7" height="7" rx="1" /><rect x="3" y="14" width="7" height="7" rx="1" /></>} />,
    List: (p: IconProps) => <Icon {...p} path={<><path d="M8 6h13M8 12h13M8 18h13" /><path d="M3 6h.01M3 12h.01M3 18h.01" /></>} />,
    // ─── Compare page icons (doc §6.1g) ───────────────────────────────────────
    Trash2: (p: IconProps) => <Icon {...p} path={<><path d="M3 6h18" /><path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6" /><path d="M8 6V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2" /><path d="M10 11v6M14 11v6" /></>} />,
    Lightbulb: (p: IconProps) => <Icon {...p} path={<><path d="M15 14c.2-1 .7-1.7 1.5-2.5A6.2 6.2 0 0 0 12 2a6.2 6.2 0 0 0-4.5 9.5C8.3 12.3 8.8 13 9 14" /><path d="M9 18h6" /><path d="M10 22h4" /></>} />,
    BadgeCheck: (p: IconProps) => <Icon {...p} path={<><path d="M3.85 8.62a4 4 0 0 1 4.78-4.77 4 4 0 0 1 6.74 0 4 4 0 0 1 4.78 4.78 4 4 0 0 1 0 6.74 4 4 0 0 1-4.77 4.78 4 4 0 0 1-6.75 0 4 4 0 0 1-4.78-4.77 4 4 0 0 1 0-6.76Z" /><path d="m9 12 2 2 4-4" /></>} />,
    Award: (p: IconProps) => <Icon {...p} path={<><circle cx="12" cy="8" r="6" /><path d="M15.5 13 17 22l-5-3-5 3 1.5-9" /></>} />,
    // ─── Profile page icons (doc §6.1h) ───────────────────────────────────────
    Mail: (p: IconProps) => <Icon {...p} path={<><rect x="2" y="4" width="20" height="16" rx="2" /><path d="m22 7-10 6L2 7" /></>} />,
    Globe: (p: IconProps) => <Icon {...p} path={<><circle cx="12" cy="12" r="10" /><path d="M2 12h20" /><path d="M12 2a15.3 15.3 0 0 1 4 10 15.3 15.3 0 0 1-4 10 15.3 15.3 0 0 1-4-10 15.3 15.3 0 0 1 4-10Z" /></>} />,
    Settings: (p: IconProps) => <Icon {...p} path={<><path d="M12.22 2h-.44a2 2 0 0 0-2 2v.18a2 2 0 0 1-1 1.73l-.43.25a2 2 0 0 1-2 0l-.15-.08a2 2 0 0 0-2.73.73l-.22.38a2 2 0 0 0 .73 2.73l.15.1a2 2 0 0 1 1 1.72v.51a2 2 0 0 1-1 1.74l-.15.09a2 2 0 0 0-.73 2.73l.22.38a2 2 0 0 0 2.73.73l.15-.08a2 2 0 0 1 2 0l.43.25a2 2 0 0 1 1 1.73V20a2 2 0 0 0 2 2h.44a2 2 0 0 0 2-2v-.18a2 2 0 0 1 1-1.73l.43-.25a2 2 0 0 1 2 0l.15.08a2 2 0 0 0 2.73-.73l.22-.39a2 2 0 0 0-.73-2.73l-.15-.08a2 2 0 0 1-1-1.74v-.5a2 2 0 0 1 1-1.74l.15-.09a2 2 0 0 0 .73-2.73l-.22-.38a2 2 0 0 0-2.73-.73l-.15.08a2 2 0 0 1-2 0l-.43-.25a2 2 0 0 1-1-1.73V4a2 2 0 0 0-2-2Z" /><circle cx="12" cy="12" r="3" /></>} />,
    Sliders: (p: IconProps) => <Icon {...p} path={<><path d="M21 6h-9" /><path d="M8 6H3" /><path d="M15 12H3" /><path d="M12 12h9" /><path d="M8 18H3" /><path d="M15 18h6" /><circle cx="11" cy="6" r="2" /><circle cx="14" cy="12" r="2" /><circle cx="11" cy="18" r="2" /></>} />,
    Headphones: (p: IconProps) => <Icon {...p} path={<><path d="M3 14h3a2 2 0 0 1 2 2v3a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-5Z" /><path d="M21 14h-3a2 2 0 0 0-2 2v3a2 2 0 0 0 2 2h1a2 2 0 0 0 2-2v-5Z" /><path d="M3 14v-3a9 9 0 0 1 18 0v3" /></>} />,
    Camera: (p: IconProps) => <Icon {...p} path={<><path d="M14.5 4h-5L7 7H4a2 2 0 0 0-2 2v9a2 2 0 0 0 2 2h16a2 2 0 0 0 2-2V9a2 2 0 0 0-2-2h-3l-2.5-3Z" /><circle cx="12" cy="13" r="3" /></>} />,
    LocateFixed: (p: IconProps) => <Icon {...p} path={<><path d="M2 12h3M19 12h3M12 2v3M12 19v3" /><circle cx="12" cy="12" r="7" /><circle cx="12" cy="12" r="2.5" /></>} />,
    Hash: (p: IconProps) => <Icon {...p} path={<><path d="M4 9h16M4 15h16M10 3 8 21M16 3l-2 18" /></>} />,
    UserRound: (p: IconProps) => <Icon {...p} path={<><circle cx="12" cy="8" r="5" /><path d="M20 21a8 8 0 0 0-16 0" /></>} />,
    // ─── College profile tab icons (doc §6.1g) ──────────────────────────────
    Phone: (p: IconProps) => <Icon {...p} path={<path d="M22 16.92v3a2 2 0 0 1-2.18 2 19.79 19.79 0 0 1-8.63-3.07 19.5 19.5 0 0 1-6-6 19.79 19.79 0 0 1-3.07-8.67A2 2 0 0 1 4.11 2h3a2 2 0 0 1 2 1.72c.13.96.36 1.9.7 2.81a2 2 0 0 1-.45 2.11L8.09 9.91a16 16 0 0 0 6 6l1.27-1.27a2 2 0 0 1 2.11-.45c.91.34 1.85.57 2.81.7A2 2 0 0 1 22 16.92Z" />} />,
    Bookmark: (p: IconProps) => <Icon {...p} path={<><path d="m19 21-7-4-7 4V5a2 2 0 0 1 2-2h10a2 2 0 0 1 2 2v16z" /></>} />,
    Pencil: (p: IconProps) => <Icon {...p} path={<><path d="M17 3a2.85 2.83 0 1 1 4 4L7.5 20.5 2 22l1.5-5.5Z" /><path d="m15 5 4 4" /></>} />,
    ExternalLink: (p: IconProps) => <Icon {...p} path={<><path d="M15 3h6v6" /><path d="M10 14 21 3" /><path d="M18 13v6a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h6" /></>} />,
    Share2: (p: IconProps) => <Icon {...p} path={<><circle cx="18" cy="5" r="3" /><circle cx="6" cy="12" r="3" /><circle cx="18" cy="19" r="3" /><path d="m8.59 13.51 6.83 3.98" /><path d="m15.41 6.51-6.82 3.98" /></>} />,
    // ─── Applications tracker icons (doc §6.1i) ──────────────────────────────
    ChevronRight: (p: IconProps) => <Icon {...p} path={<path d="m9 18 6-6-6-6" />} />,
    MoreHorizontal: (p: IconProps) => <Icon {...p} path={<><circle cx="12" cy="12" r="1" /><circle cx="19" cy="12" r="1" /><circle cx="5" cy="12" r="1" /></>} />,
    PartyPopper: (p: IconProps) => <Icon {...p} path={<><path d="M5.8 11.3 2 22l10.7-3.79" /><path d="M4 3h.01" /><path d="M22 8h.01" /><path d="M15 2h.01" /><path d="M22 20h.01" /><path d="m22 2-2.24.75a2.9 2.9 0 0 0-1.96 3.12c.1.86-.57 1.63-1.45 1.63h-.38c-.86 0-1.6.6-1.76 1.44L14 10" /><path d="m22 13-.82-.33c-.86-.34-1.82.2-1.98 1.11c-.11.7-.72 1.22-1.43 1.22H17" /><path d="m11 2 .33.82c.34.86-.2 1.82-1.11 1.98C9.52 4.9 9 5.52 9 6.23V7" /><path d="M11 13c1.93 1.93 2.83 4.17 2 5-.83.83-3.07-.07-5-2-1.93-1.93-2.83-4.17-2-5 .83-.83 3.07.07 5 2Z" /></>} />,
    // Brand icons — filled (brand logos are solid marks, not stroked).
    Linkedin: (p: IconProps) => <Icon {...p} fill="currentColor" stroke="none" path={<><path d="M16 8a6 6 0 0 1 6 6v7h-4v-7a2 2 0 0 0-4 0v7h-4v-7a6 6 0 0 1 6-6Z" /><rect x="2" y="9" width="4" height="12" /><circle cx="4" cy="4" r="2" /></>} />,
    Twitter: (p: IconProps) => <Icon {...p} fill="currentColor" stroke="none" path={<path d="M22 4.01c-.8.36-1.66.6-2.56.71a4.47 4.47 0 0 0 1.96-2.47 8.9 8.9 0 0 1-2.83 1.08 4.46 4.46 0 0 0-7.6 4.07A12.66 12.66 0 0 1 1.8 2.7a4.46 4.46 0 0 0 1.38 5.95c-.73-.02-1.42-.22-2.02-.55v.06c0 2.16 1.54 3.96 3.58 4.37a4.5 4.5 0 0 1-2.01.08 4.47 4.47 0 0 0 4.17 3.1A8.96 8.96 0 0 1 1 17.85a12.6 12.6 0 0 0 6.84 2c8.2 0 12.68-6.8 12.68-12.68 0-.2 0-.39-.01-.58.87-.63 1.62-1.41 2.22-2.3l.27-.28Z" />} />,
    Instagram: (p: IconProps) => <Icon {...p} path={<><rect x="2" y="2" width="20" height="20" rx="5" /><path d="M16 11.37A4 4 0 1 1 12.63 8 4 4 0 0 1 16 11.37Z" /><path d="M17.5 6.5h.01" /></>} />,
    Youtube: (p: IconProps) => <Icon {...p} fill="currentColor" stroke="none" path={<path d="M23.5 6.19a3.02 3.02 0 0 0-2.12-2.14C19.5 3.55 12 3.55 12 3.55s-7.5 0-9.38.5A3.02 3.02 0 0 0 .5 6.19C0 8.07 0 12 0 12s0 3.93.5 5.81a3.02 3.02 0 0 0 2.12 2.14c1.88.5 9.38.5 9.38.5s7.5 0 9.38-.5a3.02 3.02 0 0 0 2.12-2.14C24 15.93 24 12 24 12s0-3.93-.5-5.81ZM9.55 15.57V8.43L15.82 12l-6.27 3.57Z" />} />,
  };

 export const I = Object.fromEntries(Object.entries(BaseIcons).map(([name, Component]) => [
   name,
   (props: IconProps) => <IconNameContext.Provider value={name}><Component {...props} /></IconNameContext.Provider>,
 ])) as typeof BaseIcons;
