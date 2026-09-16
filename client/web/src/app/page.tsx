// Landing page — AARVETHU design system.
//
// §6.1c user-directed deviation (home ditto redesign #2, 2026-09-11): the home
// page is a DITTO of an uploaded image, superseding the §6.1b hero. Every region
// of the image maps to code (see doc/client-web-architecture.md §6.1c for the full
// region→implementation→data-source mapping table):
//
//   Hero bg        → navy gradient overlay + url('/images/hero-campus.webp')
//                    right-anchored (graceful gradient-only fallback when the
//                    file is absent — a missing background url is ignored by CSS)
//   H1             → "Find the Right College for a Brighter You." (left-aligned,
//                    trailing words amber span)
//   Search pill    → input + location (native <select> overlaid invisibly —
//                    accessible, states from real verified colleges) + orange Search →
//   Trending chips → static labels → /search?query=<chip>
//   Stat row ×4    → real counts from usePlatformStats() (migration 028)
//   Trusted-by     → CSS-initials avatars (no fake photos) + real students count
//   Quick actions  → real routes
//   Popular        → real colleges via useColleges({limit:4, sort:'rating'}),
//                    badges derived from real fields, real NAAC pills, real
//                    courses_count + reviews_count, monogram photo placeholder
//   Explore        → real categories from useCollegeCategories() → /search?institutionType=
//   Why Choose     → static feature columns + /about
//   CTA band       → navy rounded band + orange Explore Colleges → /search
//
// Every clickable element routes to a REAL route. No fabricated figures — all
// numbers are real aggregates or real card data.
'use client';
import { useRef } from 'react';
import { useRouter } from 'next/navigation';
import Image from 'next/image';
import { T, C } from '@/lib/tokens';
import { CardRail, Skeleton, EmptyState, SectionHeader } from '@/components/ui';
import { I } from '@/components/ui/icons';
import { useColleges } from '@/hooks/use-colleges';
import { useCollegeCategories } from '@/hooks/use-college-categories';
import { categoryVisual, categoryDisplayName } from '@/lib/category-icons';
import { CollegePhotoCard } from '@/components/college-photo-card';

// Hero background — the campus image only (the navy gradient/building is baked
// into the webp), right-anchored. If the image file is missing, the browser
// drops the background layer entirely (graceful — the section still renders).
const HERO_BG = `url('/images/hero-campus.webp')`;

// Dark-blue shade behind the hero text (left column) for readability — a
// left-to-right navy gradient layered over the right-anchored campus image so
// the text sits on a cool dark band while the image stays visible on the right.
// Layered in front of HERO_BG (first layer wins) — falls back to just the shade
// if the image is absent (a missing background url is ignored by CSS).
const HERO_SHADE =
  'linear-gradient(90deg, rgba(10,16,50,0.88) 0%, rgba(10,16,50,0.62) 45%, rgba(10,16,50,0.15) 78%, rgba(10,16,50,0) 100%)';

// §6.1f user-directed deviation (Founding 100+ landing update, 2026-09-15): the
// "Why Choose AARVETHU?" section is replaced with two compact partner rails —
// Learning Partners (2 tiles) and Career Partners (4 tiles) — using temporary
// brand-neutral 640×360 WebP placeholders (object-contain so real logos can
// replace them without cropping). See doc/client-web-architecture.md §6.1f.

// §6.1f Learning Partners rail — exactly 2 placeholder tiles (16:9, 640×360).
const LEARNING_PARTNERS = [
  { label: 'Learning Partner A', src: '/images/founding-learning-01.webp' },
  { label: 'Learning Partner B', src: '/images/founding-learning-02.webp' },
];

// §6.1f Career Partners rail — exactly 4 placeholder tiles (16:9, 640×360).
const CAREER_PARTNERS = [
  { label: 'Career Partner 1', src: '/images/founding-career-01.webp' },
  { label: 'Career Partner 2', src: '/images/founding-career-02.webp' },
  { label: 'Career Partner 3', src: '/images/founding-career-03.webp' },
  { label: 'Career Partner 4', src: '/images/founding-career-04.webp' },
];

// §6.1c campus photo pool + deterministic pick now live in @/lib/campus-photo.ts
// (shared with the student dashboard "Recommended" grid, §6.1e).

export default function LandingPage() {
  const router = useRouter();

  const { data, isLoading, error } = useColleges({ limit: 4, sort: 'rating' });
  const colleges = data?.colleges ?? [];

  const { data: categories } = useCollegeCategories();

  const railRef = useRef<HTMLDivElement>(null);
  const catRef = useRef<HTMLDivElement>(null);

  const scroll = (ref: React.RefObject<HTMLDivElement>, dir: number) => {
    ref.current?.scrollBy({ left: dir * 300, behavior: 'smooth' });
  };

  return (
    <>
      {/* ═══ Hero — right-anchored campus image (bg baked into the webp) ═══ */}
      {/* The hero is sized to the background image's proportions (1983×793 webp)
          with a taller effective aspect ratio so the section height responds to
          the image's visual height. Content is vertically centered; a modest top
          offset clears the fixed pill header that floats over the top. */}
      <section
        style={{
          backgroundImage: `${HERO_SHADE}, ${HERO_BG}`,
          backgroundPosition: 'center, center right',
          backgroundSize: 'cover',
          aspectRatio: '1983 / 1100',
        }}
        className="text-white flex"
      >
        <div className="w-full h-full max-w-7xl mx-auto px-4 sm:px-5 lg:px-6 flex items-center justify-center">
          {/* Hero shows ONLY the campus image (background) + an "Explore Now" CTA.
              All hero text/search/trending/quick-action content was removed by
              user request (2026-09-16). Everything below the hero is unchanged. */}
          <button
            onClick={() => router.push('/search')}
            className="h-12 shrink-0 rounded-full px-8 flex items-center justify-center gap-2 text-sm font-semibold text-white shadow-lg transition hover:opacity-90"
            style={{ background: T.action }}
          >
            Explore Now
            <I.ArrowR size={16} />
          </button>
        </div>
      </section>

      {/* ═══ Founding 100+ Partners — campaign section above Popular Colleges (§6.1f) ═══ */}
      {/* Temporary campaign copy only — no new data source. CTA routes to
          /partner/founding100, which reuses the existing college-registration
          flow. */}
      <section className="py-10">
        <div className="max-w-6xl mx-auto px-4 sm:px-5 lg:px-6">
          <div className="rounded-3xl px-6 py-8 md:px-10 md:py-10 flex flex-col md:flex-row md:items-center md:justify-between gap-6"
            style={{ background: `linear-gradient(120deg, ${T.trust} 0%, #1D36BE 100%)` }}>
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
        </div>
      </section>

      {/* ═══ Popular Colleges — rich cards (ditto §6.1c redesign) ═══ */}
      <section className="py-6">
        <div className="max-w-6xl mx-auto px-4 sm:px-5 lg:px-6">
          <SectionHeader
            title="Popular Colleges"
            viewAllLabel="View all colleges →"
            onViewAll={() => router.push('/search')}
          />
        </div>

        {isLoading ? (
          <div className="flex gap-4 px-4 sm:px-5 lg:px-6 max-w-6xl mx-auto">
            {[0, 1, 2].map((i) => (
              <Skeleton key={i} className="h-[340px] w-[270px] shrink-0" />
            ))}
          </div>
        ) : error ? (
          <div className="max-w-6xl mx-auto px-4 sm:px-5 lg:px-6">
            <EmptyState title="Unable to load colleges" description="Please try again later." />
          </div>
        ) : colleges.length === 0 ? (
          <div className="max-w-6xl mx-auto px-4 sm:px-5 lg:px-6">
            <EmptyState title="No verified colleges available yet" />
          </div>
        ) : (
          <div className="relative max-w-6xl mx-auto">
            {/* Floating scroll arrows — white circular chips pinned to the rail's
                vertical middle. Anchored to the max-w-6xl rail (not the full
                section width) so they sit right beside the cards, not at the
                screen edge. Half-overlapping the card edges (image ditto). */}
            <button
              onClick={() => scroll(railRef, -1)}
              className="absolute left-1 top-1/2 -translate-y-1/2 z-10 w-10 h-10 rounded-full flex items-center justify-center shadow-md transition hover:shadow-lg"
              style={{ background: '#fff', border: `1px solid ${C.border}` }}
              aria-label="Scroll left"
            >
              <I.ArrowL size={16} color={T.ink} />
            </button>
            <button
              onClick={() => scroll(railRef, 1)}
              className="absolute right-1 top-1/2 -translate-y-1/2 z-10 w-10 h-10 rounded-full flex items-center justify-center shadow-md transition hover:shadow-lg"
              style={{ background: '#fff', border: `1px solid ${C.border}` }}
              aria-label="Scroll right"
            >
              <I.ArrowR size={16} color={T.ink} />
            </button>
            <CardRail>
              <div ref={railRef} className="flex gap-4 overflow-x-auto px-4 sm:px-5 lg:px-6 max-w-6xl mx-auto pb-3 snap-x">
                {colleges.map((c, i) => (
                  <CollegePhotoCard
                    key={c.id}
                    college={c}
                    showHeart
                    className="w-[270px] shrink-0 snap-start"
                    priority={i < 2}
                  />
                ))}
              </div>
            </CardRail>
          </div>
        )}
      </section>

      {/* ═══ Explore by Category — real categories (ditto §6.1c redesign) ═══ */}
      <section className="py-10">
        <div className="max-w-6xl mx-auto px-4 sm:px-5 lg:px-6">
          <SectionHeader
            title="Explore by Category"
            viewAllLabel="View all categories →"
            onViewAll={() => router.push('/search')}
          />
        </div>
        {categories && categories.length > 0 ? (
          <div className="relative max-w-6xl mx-auto">
            {/* Floating scroll arrows — white circular chips pinned to the rail's
                vertical middle (image ditto, same as Popular Colleges). */}
            <button
              onClick={() => scroll(catRef, -1)}
              className="absolute left-1 top-1/2 -translate-y-1/2 z-10 w-10 h-10 rounded-full flex items-center justify-center shadow-md transition hover:shadow-lg"
              style={{ background: '#fff', border: `1px solid ${C.border}` }}
              aria-label="Scroll left"
            >
              <I.ArrowL size={16} color={T.ink} />
            </button>
            <button
              onClick={() => scroll(catRef, 1)}
              className="absolute right-1 top-1/2 -translate-y-1/2 z-10 w-10 h-10 rounded-full flex items-center justify-center shadow-md transition hover:shadow-lg"
              style={{ background: '#fff', border: `1px solid ${C.border}` }}
              aria-label="Scroll right"
            >
              <I.ArrowR size={16} color={T.ink} />
            </button>
            <CardRail>
              <div ref={catRef} className="flex gap-4 overflow-x-auto px-4 sm:px-5 lg:px-6 max-w-6xl mx-auto pb-3 snap-x">
                {categories.map((cat) => {
                  const { Icon, color } = categoryVisual(cat.category);
                  return (
                    <button
                      key={cat.category}
                      onClick={() => router.push(`/search?institutionType=${encodeURIComponent(cat.category)}`)}
                      className="shrink-0 snap-start w-52 p-4 rounded-2xl text-left flex items-center gap-3"
                      style={{ background: C.bubble, border: `1px solid ${C.border}` }}
                    >
                      <div className="w-10 h-10 rounded-xl flex items-center justify-center shrink-0" style={{ background: T.surface, color }}>
                        <Icon size={20} />
                      </div>
                      <div className="min-w-0">
                        <p className="font-bold text-sm truncate" style={{ color: T.ink }}>{categoryDisplayName(cat.category)}</p>
                        <p className="text-xs mt-0.5" style={{ color: T.body }}>
                          {cat.count} college{cat.count !== 1 ? 's' : ''}
                        </p>
                      </div>
                    </button>
                  );
                })}
              </div>
            </CardRail>
          </div>
        ) : (
          <div className="max-w-6xl mx-auto px-4 sm:px-5 lg:px-6">
            <EmptyState title="No categories yet" description="Categories appear as verified colleges are added." />
          </div>
        )}
      </section>

      {/* ═══ Partner rails — Learning + Career (§6.1f, replaces Why Choose) ═══ */}
      <section className="py-10">
        <div className="max-w-7xl mx-auto px-4 sm:px-5 lg:px-6 flex flex-col gap-8">
          {/* Learning Partners rail — exactly 2 placeholder tiles */}
          <div>
            <SectionHeader
              title="Learning Partners"
              subtitle="Founding academic institutions joining the platform"
            />
            <CardRail>
              <div className="flex gap-4 overflow-x-auto px-4 sm:px-5 lg:px-6 pb-3 snap-x">
                {LEARNING_PARTNERS.map((p) => (
                  <div
                    key={p.src}
                    className="shrink-0 snap-start w-[min(420px,85vw)]"
                    style={{ border: `1px solid ${C.border}`, borderRadius: 16, background: T.surface }}
                  >
                    <div className="rounded-2xl overflow-hidden aspect-video" style={{ background: C.bubble }}>
                      <Image
                        src={p.src}
                        alt={p.label}
                        width={640}
                        height={360}
                        className="h-full w-full object-contain"
                      />
                    </div>
                  </div>
                ))}
              </div>
            </CardRail>
          </div>

          {/* Career Partners rail — exactly 4 placeholder tiles */}
          <div>
            <SectionHeader
              title="Career Partners"
              subtitle="Founding employers and career-development partners"
            />
            <CardRail>
              <div className="flex gap-4 overflow-x-auto px-4 sm:px-5 lg:px-6 pb-3 snap-x">
                {CAREER_PARTNERS.map((p) => (
                  <div
                    key={p.src}
                    className="shrink-0 snap-start w-[min(420px,85vw)]"
                    style={{ border: `1px solid ${C.border}`, borderRadius: 16, background: T.surface }}
                  >
                    <div className="rounded-2xl overflow-hidden aspect-video" style={{ background: C.bubble }}>
                      <Image
                        src={p.src}
                        alt={p.label}
                        width={640}
                        height={360}
                        className="h-full w-full object-contain"
                      />
                    </div>
                  </div>
                ))}
              </div>
            </CardRail>
          </div>
        </div>
      </section>
    </>
  );
}
