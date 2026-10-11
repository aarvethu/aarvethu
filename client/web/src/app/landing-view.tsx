// Landing page — AARVETHU design system.
//
// §6.1c user-directed deviation (home ditto redesign #2, 2026-09-11): the home
// page is a DITTO of an uploaded image, superseding the §6.1b hero. Every region
// of the image maps to code (see docs/client-web-architecture.md §6.1c for the full
// region→implementation→data-source mapping table):
//
//   Hero bg        → navy shade overlay + admin-managed hero image
//                    (GET /api/landing/hero; static /images/hero-campus.webp
//                    fallback), cover-cropped to a 60vh band at lg+ (§6.1an)
//   H1             → "Find the Right College for a Brighter You." (left-aligned,
//                    trailing words amber span)
//   Search pill    → input + location (native <select> overlaid invisibly —
//                    accessible, states from real verified colleges) + orange Search →
//   Trending chips → static labels → /search?query=<chip>
//   Stat row ×4    → real counts from usePlatformStats() (migration 028)
//   Trusted-by     → CSS-initials avatars (no fake photos) + real students count
//   Popular        → tabbed card (2026-10-10, §6.1c/§6.1as): a segmented strip
//                    (All + categoryDisplayName() of GET /api/colleges/categories)
//                    on top of one StudentCard; picking a tab filters the rail in
//                    place via useColleges({limit:8, sort:'rating', category}),
//                    badges derived from real fields, real NAAC pills, real
//                    courses_count + reviews_count, monogram photo placeholder.
//                    One px-5 gutter aligns the title/tabs/first card; the card
//                    tucks -mt-4 so the active tab tucks behind the card face. Cards
//                    are strict w-[270px] shrink-0 (count/viewport-independent, §3.8
//                    reference width; 2026-10-10, superseding the self-tuning
//                    flex-1); both arrows always render (≥2 cards) and dim per scroll
//                    direction; the loading skeleton mirrors the card structure.
//   Explore        → real categories from useCollegeCategories() → /search?institutionType=
//   Why Choose     → static feature columns + /about
//   Founding 100+  → static campaign banner (gradient + "Partner With Us" →
//                    /partner/founding100) now leading the content column,
//                    above How it works (§6.1aq).
//   How it works   → static 6-step student-journey band (explore → … →
//                    admission secured), not the lifecycle enum
//                    (components/how-it-works.tsx, §6.1am); directly below the
//                    Founding 100+ banner.
//   Why AARVETHU   → static four-card value grid (components/why-aarvethu.tsx,
//                    §6.1aq) directly below How it works; cards 3–4 anchor to
//                    #learning-partners / #career-partners.
//   Confusion band → static orange-tint two-column reassurance band with a
//                    full-bleed, never-cropped illustration
//                    (components/landing-confusion-band.tsx, §6.1ao) directly
//                    below Why AARVETHU, above Popular Colleges.
//   CTA band       → navy rounded band + orange Explore Colleges → /search
//
// Every clickable element routes to a REAL route. No fabricated figures — all
// numbers are real aggregates or real card data.
//
// ISR data flow (§5.2): app/page.tsx is a server component that fetches these
// five public payloads with a 60s revalidate and passes them here as
// initialData. The client hooks then render immediately and do not re-fetch on
// mount (staleTime 5min), so a page view costs zero upstream calls within a TTL.
'use client';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import Image from 'next/image';
import { T, C } from '@/lib/tokens';
import { CardRail, EmptyState, SectionHeader } from '@/components/ui';
import { I } from '@/components/ui/icons';
import { useColleges } from '@/hooks/use-colleges';
import type { CollegeCard } from '@/hooks/use-colleges';
import { usePlatformStats } from '@/hooks/use-platform-stats';
import type { PlatformStats } from '@/hooks/use-platform-stats';
import { useCollegeCategories } from '@/hooks/use-college-categories';
import type { CategoryCount } from '@/hooks/use-college-categories';
import { useSearchFacets } from '@/hooks/use-search-facets';
import type { SearchFacets } from '@/hooks/use-search-facets';
import { useLandingPartners } from '@/hooks/use-partners';
import type { LandingPartner } from '@/hooks/use-partners';
import { useLandingHero } from '@/hooks/use-landing-hero';
import type { LandingHero } from '@/hooks/use-landing-hero';
import { categoryVisual, categoryDisplayName } from '@/lib/category-icons';
import { CollegePhotoCard } from '@/components/college-photo-card';
import { StudentCard } from '@/components/ui/student-card';
import { LandingCollegeTabs } from '@/components/landing-college-tabs';
import type { LandingCollegeTab } from '@/components/landing-college-tabs';
import ImageMarquee from '@/components/ImageMarquee';
import { HowItWorks } from '@/components/how-it-works';
import { WhyAarvethu } from '@/components/why-aarvethu';
import { LandingConfusionBand } from '@/components/landing-confusion-band';
import '@/components/marquee.css';
import { LuminaPageShell } from '@/components/ui/student-page-shell';
import { StudentSkeleton } from '@/components/ui/student-feedback';
import { RateLimitError } from '@/lib/api-client';

// Server-rendered (ISR) payloads. Each is optional: a failed server fetch falls
// back to the normal client fetch.
export interface LandingViewProps {
  initialColleges?: CollegeCard[] | null;
  initialStats?: PlatformStats | null;
  initialCategories?: CategoryCount[] | null;
  initialFacets?: SearchFacets | null;
  initialPartners?: LandingPartner[] | null;
  initialHero?: LandingHero | null;
}

const FIVE_MINUTES = 5 * 60 * 1000;

// Static fallback used until a Super Admin uploads a hero via
// /admin/dashboard?tab=partners (system.landing_assets slot 'hero'). If neither
// the upload nor this file resolves, the browser drops the background layer and
// the navy shade alone renders (graceful).
const DEFAULT_HERO = '/images/hero-campus.webp';

// Dark-blue shade behind the hero text (left column) for readability — a
// left-to-right navy gradient layered over the right-anchored hero image so
// the text sits on a cool dark band while the image stays visible on the right.
// Layered in front of the image (first layer wins) — falls back to just the shade
// if the image is absent (a missing background url is ignored by CSS).
const HERO_SHADE =
  'linear-gradient(90deg, rgba(10,16,50,0.88) 0%, rgba(10,16,50,0.62) 45%, rgba(10,16,50,0.15) 78%, rgba(10,16,50,0) 100%)';

// §6.1c static brand copy: trending search chips → /search?query=<chip> (real
// results when the text matches a verified college's name/city/state; an honest
// zero-result state is possible — same precedent as §6.1b).
const TRENDING = ['Engineering', 'Medicine', 'Management', 'Arts & Science', 'Law', 'Coimbatore'];

// §6.1y user-directed deviation (Landing Partners, 2026-09-24): the two partner
// rails are now DB-backed, Super-Admin-managed content from GET /api/partners
// (system.landing_partners). Tiles are image-only external links to each
// partner's website; the seeded /images/founding-*.webp placeholders render
// until a real logo is uploaded. See docs/client-web-architecture.md §6.1y.

// §6.1c campus photo pool + deterministic pick now live in @/lib/campus-photo.ts
// (shared with the student dashboard "Recommended" grid, §6.1e).

function fmtCount(n: number): string {
  return n.toLocaleString('en-IN');
}

export default function LandingView({
  initialColleges,
  initialStats,
  initialCategories,
  initialFacets,
  initialPartners,
  initialHero,
}: LandingViewProps) {
  const router = useRouter();
  const [q, setQ] = useState('');
  const [loc, setLoc] = useState('');

  // An empty ISR payload is NOT data (2026-09-30b incident): passing `[]` as
  // initialData with a 5-minute staleTime installed the empty rails as
  // authoritative for the tab's lifetime, so a repaired backend kept rendering
  // "No verified colleges" until a hard reload. Seed a hook only with a
  // non-empty payload; otherwise leave initialData undefined so it fetches.
  // usePlatformStats keeps `?? undefined` — an all-zero stats object is still
  // real data.
  const serverColleges = initialColleges?.length ? initialColleges : undefined;

  // Popular Colleges is now a tabbed card (user-directed deviation 2026-10-10,
  // §6.1c / §6.1as). `cat` holds the active institution type ('' = All, the
  // default). The All query key stays byte-identical to the ISR-seeded key
  // (institutionType omitted, not undefined), so a page view still costs zero
  // upstream calls within the TTL. Filtered tabs ride the public limiter class
  // and keep the previous rail visible (placeholderData) while they load.
  const [cat, setCat] = useState('');
  const collegeFilters = useMemo(
    () =>
      cat
        ? { limit: 8, sort: 'rating' as const, category: cat }
        : { limit: 8, sort: 'rating' as const },
    [cat],
  );
  const { data, isPending, isPlaceholderData, error } = useColleges(collegeFilters, {
    // initialData only seeds the All entry — attaching it to a filtered key
    // would show unfiltered colleges under a filtered tab.
    initialData:
      !cat && serverColleges
        ? { colleges: serverColleges, count: serverColleges.length }
        : undefined,
    staleTime: FIVE_MINUTES,
    placeholderData: (prev) => prev,
  });
  const colleges = data?.colleges ?? [];

  // Location selector options come from the lightweight facets aggregate rather
  // than fetching 100 full college cards (which cost ~75% of the landing-page
  // request payload) just to build a dropdown (§6.1f / landing amplification fix).
  const { data: facets } = useSearchFacets(initialFacets?.states?.length ? initialFacets : undefined, FIVE_MINUTES);
  const states = useMemo(
    () => (facets?.states ?? []).map((s) => s.value).sort(),
    [facets?.states],
  );

  const { data: stats } = usePlatformStats(initialStats ?? undefined, FIVE_MINUTES);
  const { data: categories } = useCollegeCategories(initialCategories?.length ? initialCategories : undefined, FIVE_MINUTES);

  // Tab labels reuse the category payload already warmed by ISR and consumed by
  // the Explore-by-Category section below — one payload, no new fetch (§3.9).
  // Tab value is the taxonomy slug (migration 074); label stays the display
  // name. A pre-074 ISR payload has no slug, so fall back to the name.
  const collegeTabs = useMemo<LandingCollegeTab[]>(
    () => [
      { value: '', label: 'All' },
      ...(categories ?? []).map((c) => ({ value: c.slug ?? c.category, label: categoryDisplayName(c.category) })),
    ],
    [categories],
  );
  const activeCatName = useMemo(
    () => categories?.find((c) => (c.slug ?? c.category) === cat)?.category ?? cat,
    [categories, cat],
  );

  // §6.1y — partner rails from the DB. Grouped by kind, ordered by position.
  const { data: partnersData, isLoading: partnersLoading } = useLandingPartners(initialPartners?.length ? initialPartners : undefined, FIVE_MINUTES);
  const partners = partnersData?.partners;
  const learningPartners = useMemo(
    () => (partners ?? []).filter((p) => p.kind === 'learning').map((p) => ({ image: p.image_url, title: p.title, href: p.website_url })),
    [partners],
  );
  const careerPartners = useMemo(
    () => (partners ?? []).filter((p) => p.kind === 'career').map((p) => ({ image: p.image_url, title: p.title, href: p.website_url })),
    [partners],
  );

  // §6.1b (admin-managed hero, 2026-10-04) — the hero background is DB-backed.
  // Seed only with a non-empty uploaded URL so a client still fetches when the
  // server read returned the empty fallback state (an uploaded hero can then
  // appear within the ISR window without a hard reload).
  const { data: heroData } = useLandingHero(initialHero?.image_url ? initialHero : undefined, FIVE_MINUTES);
  const heroUrl = heroData?.hero?.image_url || DEFAULT_HERO;

  const railRef = useRef<HTMLDivElement>(null);
  const catRef = useRef<HTMLDivElement>(null);

  // Scroll affordance (§6.1as): both arrows always render whenever there is
  // more than one card and each one is enabled/dimmed by whether the rail can
  // actually scroll that direction (§6.1as addendum). Measured on mount, on
  // tab/data change, on resize, and after webfonts settle so a late layout shift
  // cannot leave the flags stale (the old flag only re-measured on
  // length/category change and a ResizeObserver on the rail itself, which never
  // fires when only the children's scroll width grows).
  const [railNav, setRailNav] = useState({ canPrev: false, canNext: false });
  const measureRail = useCallback(() => {
    const el = railRef.current;
    if (!el) return;
    const overflow = el.scrollWidth > el.clientWidth + 4;
    setRailNav({
      canPrev: overflow && el.scrollLeft > 4,
      canNext: overflow && el.scrollLeft < el.scrollWidth - el.clientWidth - 4,
    });
  }, []);
  useEffect(() => {
    measureRail();
    const el = railRef.current;
    const ro = new ResizeObserver(measureRail);
    if (el) ro.observe(el);
    window.addEventListener('resize', measureRail);
    document.fonts?.ready.then(measureRail).catch(() => {});
    return () => {
      ro.disconnect();
      window.removeEventListener('resize', measureRail);
    };
  }, [measureRail, colleges.length, cat]);

  const goSearch = () => {
    router.push(q.trim() ? `/search?query=${encodeURIComponent(q.trim())}` : '/search');
  };
  const goLoc = (v: string) => {
    setLoc('');
    if (v) router.push(`/search?state=${encodeURIComponent(v)}`);
  };
  const scroll = (ref: React.RefObject<HTMLDivElement>, dir: number) => {
    ref.current?.scrollBy({ left: dir * 300, behavior: 'smooth' });
  };

  // Stat row — real counts. COMMENTED OUT 2026-09-11 (user request) — kept for
  // future re-use. Values: Verified Colleges / Students Reached / Verified Data /
  // Applications Tracked, from usePlatformStats() (migration 028).
  // const statRow = [
  //   { icon: <I.Building size={22} />, value: stats ? fmtCount(stats.verified_colleges) : '—', label: 'Verified Colleges' },
  //   { icon: <I.Users size={22} />, value: stats ? fmtCount(stats.students) : '—', label: 'Students Reached' },
  //   { icon: <I.ShieldCheck size={22} />, value: '100%', label: 'Verified Data' },
  //   { icon: <I.File size={22} />, value: stats ? fmtCount(stats.applications) : '—', label: 'Applications Tracked' },
  // ];

  return (
    <>
      {/* ═══ Hero — admin-managed image (default: campus webp), cover-cropped ═══ */}
      {/* The hero's box is sized by the responsive .landing-hero class (§6.1n):
          below lg it grows with its stacked content (min-height floors keep the
          image's visual proportion); at lg+ it is a 60vh band with a 440px floor
          so arbitrary-ratio uploads (portrait 9:16 included) are cover-cropped
          with no empty space. Content is vertically centered; below lg a top pad
          clears the fixed pill header that floats over the top. */}
      <section
        style={{
          backgroundImage: `${HERO_SHADE}, url('${heroUrl}')`,
          backgroundPosition: 'center, center',
          backgroundSize: 'cover',
        }}
        className="landing-hero text-white flex"
      >
        <div className="w-full h-full max-w-[1536px] mx-auto px-4 sm:px-5 lg:px-6 flex flex-col justify-center pt-24 pb-12 md:pt-16 md:pb-12 lg:pt-0 lg:pb-0">
          {/* H1 — left-aligned, trailing words amber */}
          <h1 className="text-4xl sm:text-5xl md:text-6xl font-extrabold tracking-tight leading-tight max-w-4xl">
            Find the Right College for a{' '}
            <span style={{ color: '#FFB347' }}>Brighter You.</span>
          </h1>
          <p className="mt-3 max-w-2xl text-base md:text-lg" style={{ color: 'rgba(255,255,255,0.82)' }}>
            Discover, compare and apply to accredited colleges across India — trusted and transparent.
          </p>

          {/* White search pill — input + location + Search → */}
          <div className="mt-5 max-w-3xl bg-white rounded-3xl md:rounded-full p-2">
            <div className="flex flex-col md:flex-row md:items-center gap-2 md:gap-0">
              <div className="flex-1 flex items-center gap-2 px-3">
                <I.Search size={18} className="shrink-0" color={C.muted} />
                <input
                  value={q}
                  onChange={(e) => setQ(e.target.value)}
                  onKeyDown={(e) => e.key === 'Enter' && goSearch()}
                  placeholder="Search colleges, courses, cities…"
                  className="flex-1 outline-none text-sm py-2 bg-transparent min-w-0"
                  style={{ color: T.ink }}
                />
              </div>
              <div className="hidden md:block w-px h-6 bg-black/10" />
              <div className="relative flex-1">
                <div className="flex items-center gap-2 px-3 py-2 text-sm pointer-events-none select-none whitespace-nowrap">
                  <I.MapPin size={15} className="shrink-0" color={C.muted} />
                  <span className="truncate" style={{ color: T.ink }}>
                    {states.includes(loc) ? loc : 'All India'}
                  </span>
                  <I.ChevronDown size={14} className="shrink-0" color={C.muted} />
                </div>
                <select
                  value={loc}
                  onChange={(e) => goLoc(e.target.value)}
                  aria-label="Filter by state"
                  className="absolute inset-0 w-full h-full opacity-0 cursor-pointer bg-transparent"
                >
                  <option value="">All India</option>
                  {states.map((s) => (
                    <option key={s} value={s}>{s}</option>
                  ))}
                </select>
              </div>
              <button
                onClick={goSearch}
                className="h-11 shrink-0 rounded-full px-5 flex items-center justify-center gap-1.5 text-sm font-semibold text-white transition hover:opacity-90 w-full md:w-auto"
                style={{ background: T.action }}
              >
                Search
                <I.ArrowR size={15} />
              </button>
            </div>
          </div>

          {/* Trending chips */}
          <div className="mt-4 flex flex-wrap items-center gap-2 text-sm">
            <span className="text-white/70 font-medium">Trending:</span>
            {TRENDING.map((chip) => (
              <button
                key={chip}
                onClick={() => router.push(`/search?query=${encodeURIComponent(chip)}`)}
                className="rounded-full px-3 py-1 text-white text-xs sm:text-sm transition hover:opacity-80"
                style={{ background: 'rgba(255,255,255,0.10)' }}
              >
                {chip}
              </button>
            ))}
          </div>

          {/* Quick-action tiles (Find Colleges / Compare / Courses / Fees /
              Trends / Verify) were removed from the hero on 2026-10-04 — the
              real routes remain reachable from the nav/search pill. */}

          {/* Stat row — real counts. COMMENTED OUT 2026-09-11 (user request) —
              kept for future re-use (see commented statRow above). */}
          {/* <div className="mt-10 grid grid-cols-2 md:grid-cols-4 gap-4 max-w-3xl">
            {statRow.map((s) => (
              <div key={s.label}>
                <div className="flex items-center gap-2 text-white/85">
                  {s.icon}
                  <span className="text-2xl md:text-3xl font-black">{s.value}</span>
                </div>
                <p className="text-xs mt-1" style={{ color: 'rgba(255,255,255,0.7)' }}>{s.label}</p>
              </div>
            ))}
          </div> */}

          {/* "Trusted by N students" — CSS-initials avatars, real students count.
              COMMENTED OUT 2026-09-11 (user request) — kept for future re-use. */}
          {/* <div className="mt-10 flex items-center gap-3 max-w-3xl">
            <div className="flex -space-x-2">
              {['A', 'R', 'K'].map((ch, i) => (
                <span
                  key={i}
                  className="w-9 h-9 rounded-full flex items-center justify-center text-xs font-bold ring-2 ring-white/30"
                  style={{
                    background: `linear-gradient(135deg, ${['#FF6600', '#10B981', '#3B82F6'][i]}, ${['#C2410C', '#047857', '#1D4ED8'][i]})`,
                    color: '#fff',
                  }}
                >
                  {ch}
                </span>
              ))}
            </div>
            <p className="text-sm" style={{ color: 'rgba(255,255,255,0.85)' }}>
              Trusted by{' '}
              <span className="font-bold text-white">
                {stats ? fmtCount(stats.students) : '—'}
              </span>{' '}
              student{stats && stats.students !== 1 ? 's' : ''} on AARVETHU
            </p>
          </div> */}
        </div>
      </section>

      <LuminaPageShell maxWidth="page" dock={false} className="!p-0">

      {/* ═══ Founding 100+ banner + How it works — the campaign banner now leads
          the content column (moved above How it works, user request 2026-10-09;
          previously below the partner rails, §6.1am). Both blocks share the same
          max-w-[1536px] container so no wrapper is hand-rolled (§3.8). ═══ */}
      <section className="py-6 md:py-8">
        <div className="max-w-[1536px] mx-auto px-4 sm:px-5 lg:px-6 flex flex-col gap-6 md:gap-8">
          {/* Founding 100+ Partners — campaign banner. Temporary campaign copy
              only — no new data source. CTA routes to /partner/founding100,
              which reuses the existing college-registration flow. */}
          <div
            className="rounded-3xl px-6 py-8 md:px-10 md:py-10 flex flex-col md:flex-row md:items-center md:justify-between gap-6"
            style={{ background: `linear-gradient(120deg, #F5B041 0%, #D4880F 100%)` }}
          >
            <div className="max-w-xl">
              <p className="text-xs font-bold uppercase tracking-widest" style={{ color: 'rgba(255,255,255,0.85)' }}>
                Founding 100+ Partners
              </p>
              <h2 className="mt-2 text-2xl md:text-3xl font-black tracking-tight text-white">
                Be among the first 100+ institutions on AARVETHU.
              </h2>
              <p className="mt-3 text-sm md:text-base leading-relaxed" style={{ color: 'rgba(255,255,255,0.85)' }}>
                Join as a college partner and establish your place on the
                platform from day one.
              </p>
            </div>
            <button
              onClick={() => router.push('/partner/founding100')}
              className="shrink-0 h-12 rounded-full px-6 flex items-center justify-center gap-1.5 text-sm font-semibold text-white transition hover:opacity-90"
              style={{ background: T.action }}
            >
              Partner With Us
              <I.ArrowR size={15} />
            </button>
          </div>

          <HowItWorks />
        </div>
      </section>

      {/* ═══ Why AARVETHU — four static value cards (user request 2026-10-09),
           inserted between How it works and the Confusion band. Static, no
           fetch (components/why-aarvethu.tsx, §6.1aq); cards 3–4 anchor to the
           partner rails below. ═══ */}
      <section className="pb-6 md:pb-8">
        <div className="max-w-[1536px] mx-auto px-4 sm:px-5 lg:px-6">
          <WhyAarvethu />
        </div>
      </section>

      {/* ═══ Confusion band — "Choosing the right college can be confusing"
           (user request 2026-10-04), directly after Why AARVETHU (moved below it
           2026-10-09). Static full-illustration band
           (components/landing-confusion-band.tsx, §6.1ao). ═══ */}
      <section className="py-4">
        <div className="max-w-[1536px] mx-auto px-4 sm:px-5 lg:px-6">
          <LandingConfusionBand />
        </div>
      </section>

      {/* ═══ Popular Colleges — tabbed card (user-directed deviation 2026-10-10,
           §6.1c / §6.1as). The tab strip (All + verified categories) sits on top
           of one big StudentCard; picking a tab filters the rail in place via
           useColleges({category}) on the public limiter class. One px-5 gutter
           aligns title → tab → first card; the card tucks -mt-4 so the active
           tab lands on white. Arrows and every state live inside the card. ═══ */}
      <section className="py-6">
        <div className="max-w-[1536px] mx-auto px-4 sm:px-5 lg:px-6">
          <SectionHeader
            title="Popular Colleges"
            viewAllLabel="View all colleges →"
            onViewAll={() => router.push('/search')}
          />
          <LandingCollegeTabs
            tabs={collegeTabs}
            active={cat}
            onChange={(v) => {
              setCat(v);
              railRef.current?.scrollTo({ left: 0, behavior: 'auto' });
            }}
          />
          <StudentCard className="relative -mt-4 pt-5 pb-4 px-5">
            {isPending && !data ? (
              <div className="flex gap-4 pb-1">
                {/* Structure-shaped skeleton (§6.1as): mirrors CollegePhotoCard's
                    media aspect + 2-line title + pill row + stat grid + CTA bar at
                    the same strict w-[270px] shrink-0 sizing as the data cards, so the
                    N→data swap causes no layout jump. The card's px-5 is the gutter. */}
                {[0, 1, 2, 3, 4].map((i) => (
                  <div key={i} className="flex w-[270px] shrink-0 flex-col overflow-hidden rounded-2xl bg-lumina-card">
                    <StudentSkeleton className="college-card-media w-full rounded-none" />
                    <div className="flex flex-1 flex-col gap-2 p-4">
                      <StudentSkeleton className="h-4 w-4/5" />
                      <StudentSkeleton className="h-4 w-3/5" />
                      <StudentSkeleton className="h-3 w-1/2" />
                      <div className="flex gap-2 pt-1">
                        <StudentSkeleton className="h-5 w-16 rounded-full" />
                        <StudentSkeleton className="h-5 w-16 rounded-full" />
                      </div>
                      <div className="mt-1 grid grid-cols-2 gap-3">
                        <StudentSkeleton className="h-8 rounded-lg" />
                        <StudentSkeleton className="h-8 rounded-lg" />
                      </div>
                      <div className="mt-auto flex gap-2 pt-2">
                        <StudentSkeleton className="h-11 flex-1 rounded-xl" />
                        <StudentSkeleton className="h-11 w-16 rounded-xl" />
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            ) : error ? (
              error instanceof RateLimitError ? (
                <EmptyState
                  title="High traffic right now"
                  description={`We're retrying automatically in about ${Math.max(1, Math.ceil(error.retryAfterMs / 1000))}s.`}
                />
              ) : (
                <EmptyState title="Unable to load colleges" description="Please try again later." />
              )
            ) : colleges.length === 0 ? (
                <EmptyState
                  title={cat ? `No verified ${categoryDisplayName(activeCatName)} colleges yet` : 'No verified colleges available yet'}
                  description={cat ? 'Try another category — new colleges are added as they are verified.' : undefined}
                />
            ) : (
              <div className="relative">
                {/* Floating scroll arrows — white circular chips pinned to the
                    rail's vertical middle. Both render whenever there is more than
                    one card; each is disabled + dimmed only when the rail cannot
                    scroll that way (§6.1as addendum). -left-2/-right-2 parks each
                    40px chip half in the card's 20px gutter so it clears the first
                    card; the rgba border keeps it visible against white. */}
                {colleges.length > 1 && (
                  <>
                    <button
                      onClick={() => railNav.canPrev && scroll(railRef, -1)}
                      disabled={!railNav.canPrev}
                      className={`absolute -left-2 top-1/2 -translate-y-1/2 z-10 w-10 h-10 rounded-full hidden md:flex items-center justify-center shadow-md transition ${
                        railNav.canPrev ? 'hover:shadow-lg' : 'opacity-40 cursor-default'
                      }`}
                      style={{ background: '#fff', border: '1px solid rgba(0,0,0,0.12)' }}
                      aria-label="Scroll left"
                      aria-disabled={!railNav.canPrev}
                    >
                      <I.ArrowL size={16} color={T.ink} />
                    </button>
                    <button
                      onClick={() => railNav.canNext && scroll(railRef, 1)}
                      disabled={!railNav.canNext}
                      className={`absolute -right-2 top-1/2 -translate-y-1/2 z-10 w-10 h-10 rounded-full hidden md:flex items-center justify-center shadow-md transition ${
                        railNav.canNext ? 'hover:shadow-lg' : 'opacity-40 cursor-default'
                      }`}
                      style={{ background: '#fff', border: '1px solid rgba(0,0,0,0.12)' }}
                      aria-label="Scroll right"
                      aria-disabled={!railNav.canNext}
                    >
                      <I.ArrowR size={16} color={T.ink} />
                    </button>
                  </>
                )}
                <div
                  ref={railRef}
                  onScroll={measureRail}
                  className={`flex gap-4 overflow-x-auto snap-x pb-1 aur-hide-scrollbar ${isPlaceholderData ? 'opacity-60' : ''}`}
                >
                  {colleges.map((c, i) => (
                    <CollegePhotoCard
                      key={c.id}
                      college={c}
                      showHeart
                      sizes="270px"
                      className="w-[270px] shrink-0 snap-start"
                      priority={i < 2}
                    />
                  ))}
                </div>
              </div>
            )}
          </StudentCard>
        </div>
      </section>

      {/* ═══ Explore by Category — real categories (ditto §6.1c redesign) ═══ */}
      <section className="py-10">
        <div className="max-w-[1536px] mx-auto px-4 sm:px-5 lg:px-6">
          <SectionHeader
            title="Explore by Category"
            viewAllLabel="View all categories →"
            onViewAll={() => router.push('/search')}
          />
        </div>
        {categories && categories.length > 0 ? (
          <div className="relative max-w-[1536px] mx-auto">
            {/* Floating scroll arrows — white circular chips pinned to the rail's
                vertical middle (image ditto, same as Popular Colleges). */}
            <button
              onClick={() => scroll(catRef, -1)}
              className="absolute left-1 top-1/2 -translate-y-1/2 z-10 w-10 h-10 rounded-full hidden md:flex items-center justify-center shadow-md transition hover:shadow-lg"
              style={{ background: '#fff', border: `1px solid ${C.border}` }}
              aria-label="Scroll left"
            >
              <I.ArrowL size={16} color={T.ink} />
            </button>
            <button
              onClick={() => scroll(catRef, 1)}
              className="absolute right-1 top-1/2 -translate-y-1/2 z-10 w-10 h-10 rounded-full hidden md:flex items-center justify-center shadow-md transition hover:shadow-lg"
              style={{ background: '#fff', border: `1px solid ${C.border}` }}
              aria-label="Scroll right"
            >
              <I.ArrowR size={16} color={T.ink} />
            </button>
            <CardRail>
              <div ref={catRef} className="flex gap-4 overflow-x-auto px-4 sm:px-5 lg:px-6 max-w-[1536px] mx-auto pb-3 snap-x">
                {categories.map((c) => {
                  const { Icon, color } = categoryVisual(c.category, c.icon, c.color);
                  const slug = c.slug ?? c.category;
                  return (
                    <button
                      key={slug}
                      onClick={() => router.push(`/search?category=${encodeURIComponent(slug)}`)}
                      className="shrink-0 snap-start w-52 p-4 rounded-2xl text-left flex items-center gap-3"
                      style={{ background: C.bubble, border: `1px solid ${C.border}` }}
                    >
                      <div className="w-10 h-10 rounded-xl flex items-center justify-center shrink-0" style={{ background: T.surface, color }}>
                        <Icon size={20} />
                      </div>
                      <div className="min-w-0">
                        <p className="font-bold text-sm truncate" style={{ color: T.ink }}>{categoryDisplayName(c.category)}</p>
                        <p className="text-xs mt-0.5" style={{ color: T.body }}>
                          {c.count} college{c.count !== 1 ? 's' : ''}
                        </p>
                      </div>
                    </button>
                  );
                })}
              </div>
            </CardRail>
          </div>
        ) : (
          <div className="max-w-[1536px] mx-auto px-4 sm:px-5 lg:px-6">
            <EmptyState title="No categories yet" description="Categories appear as verified colleges are added." />
          </div>
        )}
      </section>

      {/* ═══ Partner rails — Learning + Career (§6.1y, DB-backed) ═══ */}
      <section className="py-10">
        <div className="max-w-[1536px] mx-auto px-4 sm:px-5 lg:px-6 flex flex-col gap-8">
          {/* Learning Partners rail — auto-scrolling ImageMarquee (single row:
              left→right). Each tile links to the partner's website. The anchor
              wrapper always renders so #learning-partners (why-aarvethu.tsx)
              still resolves, but a rail with zero rows (a legitimate
              admin-owned state, §6.1y) hides its header + marquee instead of
              painting an orphaned header over an empty animated container. */}
          <div id="learning-partners" className="flex flex-col gap-6 scroll-mt-24">
            {partnersLoading ? (
              <>
                <SectionHeader title="Aarvethu's Learning Partners" />
                <div className="flex gap-6 overflow-hidden">
                  {[0, 1, 2].map((i) => (
                    <StudentSkeleton key={i} className="aspect-[16/10] w-[280px] shrink-0 rounded-2xl" />
                  ))}
                </div>
              </>
            ) : learningPartners.length > 0 ? (
              <>
                <SectionHeader title="Aarvethu's Learning Partners" />
                <ImageMarquee direction="left" items={learningPartners} showIcon={false} />
              </>
            ) : null}
          </div>

          {/* Career Partners rail — auto-scrolling ImageMarquee (single row:
              left→right). Each tile links to the partner's website. Same
              empty-kind handling as the learning rail; the #career-partners
              anchor stays resolvable. */}
          <div id="career-partners" className="flex flex-col gap-6 scroll-mt-24">
            {partnersLoading ? (
              <>
                <SectionHeader title="Aarvethu's Career Partners" />
                <div className="flex gap-6 overflow-hidden">
                  {[0, 1, 2].map((i) => (
                    <StudentSkeleton key={i} className="aspect-[16/10] w-[280px] shrink-0 rounded-2xl" />
                  ))}
                </div>
              </>
            ) : careerPartners.length > 0 ? (
              <>
                <SectionHeader title="Aarvethu's Career Partners" />
                <ImageMarquee direction="right" items={careerPartners} showIcon={false} />
              </>
            ) : null}
          </div>

          {/* Future-starts image + Explore Colleges CTA (user request 2026-09-16;
              never-crop treatment 2026-10-10): shows future-starts.webp below
              Career Partners with the reference copper "Explore Colleges" button
              → /search. The webp is a text-bearing banner (headline + icons on
              the left, student + campus on the right) at an intrinsic 1889×832
              (~2.27:1) ratio, so it renders at that exact ratio at every
              breakpoint — the full message is always visible, never cropped
              (same never-crop treatment as the Confusion band, §6.1ao). The
              button sits below it; no shade. */}
          <div className="rounded-3xl overflow-hidden relative">
            <div className="relative aspect-[1889/832]">
              <Image
                src="/images/future-starts.webp"
                alt="Your dream college starts here — explore, compare, get expert guidance, and apply"
                fill
                priority
                className="object-cover object-center"
              />
            </div>
            <div className="flex justify-center p-6 sm:px-10 sm:py-8">
              <button
                onClick={() => router.push('/search')}
                className="h-12 shrink-0 rounded-full px-8 flex items-center justify-center gap-2 text-sm font-semibold text-white shadow-lg transition hover:opacity-90"
                style={{ background: T.action }}
              >
                Explore Colleges
                <I.ArrowR size={16} />
              </button>
            </div>
          </div>
        </div>
      </section>
      </LuminaPageShell>
    </>
  );
}
