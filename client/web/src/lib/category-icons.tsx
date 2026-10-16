'use client';
// category-icons.tsx — "Explore by Category" landing tiles: maps the real
// institution-type enum values (lib/india.ts INSTITUTION_TYPES) to a react-icons
// FA5 glyph + an accent color + a short display name. One honest place to extend
// as new institution types enter verified data (AGENTS.md §3.6).
//
// Colors are documented accents, not new design tokens — the four brand tokens
// (trust/action/growth) plus a few curated accent hexes used only for category
// tiles. Unknown/future enum values fall back to a neutral university glyph +
// trust blue so tiles never break.
import type { IconType } from 'react-icons';
import { useContext } from 'react';
import { PublicIconContext } from '@/components/editorial/icon-context';
import { IllustrativeIcon } from '@/components/editorial/illustrative-icon';
import {
  FaCogs,
  FaBook,
  FaStethoscope,
  FaChartBar,
  FaBalanceScale,
  FaSeedling,
  FaPaw,
  FaTooth,
  FaPills,
  FaUserNurse,
  FaGavel,
  FaTools,
  FaDraftingCompass,
  FaBriefcase,
  FaUtensils,
  FaChalkboardTeacher,
  FaPalette,
  FaTshirt,
  FaHeartbeat,
  FaWheelchair,
  FaNotesMedical,
  FaLaptop,
  FaUniversity,
  FaLandmark,
  FaSchool,
  FaBuilding,
  FaHardHat,
  FaFlask,
  FaMicroscope,
} from 'react-icons/fa';
import { T } from '@/lib/tokens';

const VIOLET = '#7C3AED';
const SLATE = '#64748B';

type Visual = { Icon: IconType; color: string };

// Strip the trailing ' College' / generic suffix for a short tile label.
export function categoryDisplayName(category: string): string {
  return category.replace(/\s*College$/, '').replace(/\s*Higher Education Institution$/, '');
}

const MAP: Record<string, Visual> = {
  'Engineering College': { Icon: FaCogs, color: SLATE },
  'Arts & Science College': { Icon: FaBook, color: T.action },
  'Medical College': { Icon: FaStethoscope, color: T.trust },
  'Dental College': { Icon: FaTooth, color: '#0EA5E9' },
  'Pharmacy College': { Icon: FaPills, color: '#14B8A6' },
  'Nursing College': { Icon: FaUserNurse, color: '#EC4899' },
  'Law College': { Icon: FaBalanceScale, color: T.ink },
  'Agriculture College': { Icon: FaSeedling, color: T.growth },
  'Veterinary College': { Icon: FaPaw, color: '#A16207' },
  'Polytechnic': { Icon: FaTools, color: '#F59E0B' },
  'Architecture College': { Icon: FaDraftingCompass, color: '#8B5CF6' },
  'Management College': { Icon: FaChartBar, color: VIOLET },
  'Hotel Management College': { Icon: FaUtensils, color: '#EA580C' },
  'Teacher Education College': { Icon: FaChalkboardTeacher, color: '#0891B2' },
  'Design College': { Icon: FaPalette, color: '#D946EF' },
  'Fashion College': { Icon: FaTshirt, color: '#DB2777' },
  'Allied Health Sciences College': { Icon: FaHeartbeat, color: '#EF4444' },
  'Physiotherapy College': { Icon: FaWheelchair, color: '#0D9488' },
  'Paramedical College': { Icon: FaNotesMedical, color: '#F43F5E' },
  'Computer/IT College': { Icon: FaLaptop, color: '#2563EB' },
  'University': { Icon: FaUniversity, color: T.trust },
  'Deemed University': { Icon: FaLandmark, color: '#4F46E5' },
  'Autonomous College': { Icon: FaSchool, color: '#0EA5E9' },
  'Government College': { Icon: FaLandmark, color: '#0F766E' },
  'Private College': { Icon: FaBuilding, color: '#6D28D9' },
  'Other Higher Education Institution': { Icon: FaFlask, color: SLATE },
};

// Safe fallback for any DB value not in the map above (future-proof).
const FALLBACK: Visual = { Icon: FaUniversity, color: T.trust };

// ICON_BY_KEY maps the admin-authored category icon allowlist (migration 074,
// mirrored in configschema.CollegeCategoryIcons) to a glyph. An admin-created
// category carries `icon` + optional `color`; when present they win over the
// legacy name→glyph MAP so new categories render without a client release.
const ICON_BY_KEY: Record<string, IconType> = {
  university: FaUniversity,
  building: FaBuilding,
  stethoscope: FaStethoscope,
  scale: FaBalanceScale,
  flask: FaFlask,
  briefcase: FaBriefcase,
  palette: FaPalette,
  wrench: FaTools,
  leaf: FaSeedling,
  'heart-pulse': FaHeartbeat,
  'graduation-cap': FaSchool,
  cpu: FaLaptop,
  'pen-tool': FaDraftingCompass,
  hotel: FaUtensils,
  plane: FaLandmark,
  'book-open': FaBook,
  landmark: FaLandmark,
  shield: FaBalanceScale,
  globe: FaUniversity,
  sparkles: FaUniversity,
};

const PUBLIC_NAMES = new Map<IconType, string>([
  [FaUniversity, 'Building'], [FaLandmark, 'Landmark'], [FaBuilding, 'Building'],
  [FaSchool, 'GraduationCap'], [FaBook, 'BookOpen'], [FaStethoscope, 'Stethoscope'],
  [FaTooth, 'medical'], [FaPills, 'medical'], [FaUserNurse, 'medical'],
  [FaHeartbeat, 'medical'], [FaNotesMedical, 'medical'], [FaSeedling, 'Sprout'],
  [FaChartBar, 'BarChart'], [FaBriefcase, 'Briefcase'], [FaBalanceScale, 'Scale'],
  [FaGavel, 'Scale'], [FaCogs, 'Settings'], [FaTools, 'Settings'],
  [FaLaptop, 'compare'], [FaFlask, 'medical'], [FaMicroscope, 'medical'],
]);
const publicGlyphs = new Map<IconType, IconType>();
function withPublicStyle(Glyph: IconType): IconType {
  const cached = publicGlyphs.get(Glyph);
  if (cached) return cached;
  const Styled: IconType = ({ size, ...props }) => {
    const publicStyle = useContext(PublicIconContext);
    if (!publicStyle) return <Glyph size={size} {...props} />;
    return <IllustrativeIcon name={PUBLIC_NAMES.get(Glyph) ?? 'category-detail'} size={size ?? 32} fallback={<Glyph size={24} />} className={props.className} />;
  };
  publicGlyphs.set(Glyph, Styled);
  return Styled;
}

// categoryVisual resolves a tile's glyph/color. Server-provided icon/color
// (admin taxonomy) take precedence; otherwise the legacy name MAP is used, and
// anything unknown falls back to a neutral university glyph + trust blue.
export function categoryVisual(category: string, icon?: string, color?: string): Visual {
  const base = MAP[category] ?? FALLBACK;
  const glyph = icon ? ICON_BY_KEY[icon] : undefined;
  return { Icon: withPublicStyle(glyph ?? base.Icon), color: color || base.color };
}
