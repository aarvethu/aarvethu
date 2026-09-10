 // icons.tsx — ported from reference lines 24–70.
 // Each icon is a function component preserving exact stroke, viewBox, and path data.
 import React from 'react';
 
 type IconProps = {
   size?: number;
   color?: string;
   fill?: string;
   className?: string;
   style?: React.CSSProperties;
 };
 
 const Icon: React.FC<IconProps & { path: React.ReactNode }> = ({ path, size = 16, color = 'currentColor', fill = 'none', ...rest }) => (
   <svg width={size} height={size} viewBox="0 0 24 24" fill={fill} stroke={color} strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" {...rest}>
     {path}
   </svg>
 );
 
 export const I = {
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
 };

(End of file - total 61 lines)