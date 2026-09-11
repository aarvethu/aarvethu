// Landing page — AARVETHU design system (Phase A/B).
// Trust-blue hero, white search pill, action-colored "Explore Colleges" CTA.
// Fetches verified colleges from GET /api/colleges.
// implementation-plan.md §6.4.1 #1: search box → router.push('/search').
//
// §6.1b user-directed deviation (2026-09-11): the hero is a DITTO redesign of the
// uploaded image, replacing the reference hero (doc/client-architecture.md §6.1b).
// The royal-blue gradient + dot grid, announcement pill, H1 with only the trailing
// "e." peach, verbatim subtext, white rounded-full search bar with location (native
// <select> overlaid invisibly — accessible, no fake dropdowns) + stream selects,
// 4 trending chips, CTA row, and the 4-column stats band are all STATIC BRAND COPY
// (no fake APIs, no pretend-computed values). Every clickable element routes to a
// REAL route: /search?query= / ?state= (existing GET /api/colleges filters) and
// /applications (anon hits the real RoleGate login prompt).
'use client';
import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { T, C, HERO_BG } from '@/lib/tokens';
import { Btn, Card, SectionHeader, CardRail, Skeleton, EmptyState } from '@/components/ui';
import { I } from '@/components/ui/icons';
import { useColleges } from '@/hooks/use-colleges';

// §6.1b static brand copy (ditto image, no data): stream list for the select.
// The server has no stream facet — a stream selection routes to /search?query=<stream>
// (text-matches name/city/state; an honest zero-result state is possible).
const STREAMS = ['Engineering', 'Management', 'Medicine', 'Arts & Science', 'Law', 'Commerce', 'Design'];

// §6.1b static brand copy (ditto image, no data): trending search chips. These
// text-match the verified seed colleges (name/city/state ILIKE) so each returns
// real results via /search?query=<chip>.
const TRENDING = ['Engineering', 'Arts & Science', 'Tamil Nadu', 'Coimbatore'];

// §6.1b static brand copy (ditto image, no data): stats band values + labels.
// Numbers are claims, not computed anywhere (accepted tradeoff, doc §6.1b).
// COMMENTED OUT 2026-09-11 (user request) — kept for future re-use:
// const STATS: Array<[string, string]> = [
//   ['98.4%', 'Claim verification rate'],
//   ['1.2M+', 'Admissions guided'],
//   ['₹48 Cr+', 'Scholarships unlocked'],
//   ['0', 'Hidden fees'],
// ];

export default function LandingPage() {
  const router = useRouter();
  const [q, setQ] = useState('');
  const [loc, setLoc] = useState('');
  const [stream, setStream] = useState('');
  const { data, isLoading, error } = useColleges();
  const colleges = data?.colleges ?? [];

  // §6.1b: location options derive from real verified colleges (same pattern as
  // /search) so every state option returns real results via /search?state=<State>.
  const { data: locData } = useColleges({ limit: 100 });
  const states = [...new Set((locData?.colleges ?? []).map((c) => c.state))].sort();

  const goSearch = () => {
    router.push(q.trim() ? `/search?query=${encodeURIComponent(q.trim())}` : '/search');
  };

  const goLoc = (v: string) => {
    setLoc('');
    if (v) router.push(`/search?state=${encodeURIComponent(v)}`);
  };

  const goStream = (v: string) => {
    setStream('');
    if (v) router.push(`/search?query=${encodeURIComponent(v)}`);
  };

  return (
    <>
      {/* Hero section — §6.1b royal-blue gradient + dot grid. Extends to the very
          top so it sits behind the transparent fixed pill header (blends seamlessly). */}
      <section
        style={{ backgroundImage: HERO_BG, backgroundSize: '100% 100%, 22px 22px' }}
        className="pb-16"
      >
        {/* pt-28/pt-32 clears the ~68px fixed header so hero content sits below it */}
        <div className="max-w-6xl mx-auto px-4 sm:px-5 lg:px-6 pt-28 md:pt-32 text-center">
          {/* Announcement pill → /applications (anon hits real RoleGate login prompt) */}
          <button
            onClick={() => router.push('/applications')}
            className="inline-flex items-center gap-2 rounded-full px-4 py-1.5 text-xs sm:text-sm font-medium text-white/90 transition hover:opacity-90"
            style={{ background: 'rgba(255,255,255,0.12)', border: '1px solid rgba(255,255,255,0.22)' }}
          >
            <span className="relative flex h-2 w-2">
              <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-[#10B981] opacity-75" />
              <span className="relative inline-flex h-2 w-2 rounded-full bg-[#10B981]" />
            </span>
            <span>🎓</span>
            <span>2025 Admissions Open across 1,800+ Verified Universities • Live Application Tracker →</span>
          </button>

          {/* H1 — "Future." is an orange gradient (peach → action orange) */}
          <h1 className="mt-5 text-4xl sm:text-5xl md:text-6xl font-black tracking-tight text-white leading-tight">
            Choose What Shapes
            <br />
            Your{' '}
            <span
              style={{
                background: 'linear-gradient(90deg, #FFD9A0, #FF6600)',
                WebkitBackgroundClip: 'text',
                backgroundClip: 'text',
                color: 'transparent',
              }}
            >
              Future.
            </span>
          </h1>
          <p className="mt-4 max-w-2xl mx-auto text-base md:text-lg" style={{ color: 'rgba(255,255,255,0.82)' }}>
            Discover, compare, verify and apply to accredited colleges across India — all in one
            trusted, transparent platform backed by verified outcomes.
          </p>

          {/* White rounded-full search bar — input + location + stream + Search → */}
          <div className="mt-8 max-w-3xl mx-auto bg-white rounded-[28px] md:rounded-full p-2 shadow-xl">
            <div className="flex flex-col md:flex-row md:items-center gap-2 md:gap-0">
              {/* Input */}
              <div className="flex-1 flex items-center gap-2 px-3">
                <I.Search size={18} className="shrink-0" color={C.muted} />
                <input
                  value={q}
                  onChange={(e) => setQ(e.target.value)}
                  onKeyDown={(e) => e.key === 'Enter' && goSearch()}
                  placeholder="Search 5,000+ colleges, courses…"
                  className="flex-1 outline-none text-sm py-2 bg-transparent min-w-0"
                  style={{ color: T.ink }}
                />
              </div>

              <div className="hidden md:block w-px h-6 bg-black/10" />

              {/* Location select — native <select> overlaid invisibly (accessible) */}
              <div className="relative flex-1">
                <div className="flex items-center gap-2 px-3 py-2 text-sm pointer-events-none select-none whitespace-nowrap">
                  <span>📍</span>
                  <span className="truncate" style={{ color: T.ink }}>
                    {states.includes(loc) ? loc : 'All India (Any City)'}
                  </span>
                  <I.ChevronDown size={14} className="shrink-0" color={C.muted} />
                </div>
                <select
                  value={loc}
                  onChange={(e) => goLoc(e.target.value)}
                  aria-label="Filter by state"
                  className="absolute inset-0 w-full h-full opacity-0 cursor-pointer bg-transparent"
                >
                  <option value="">All India (Any City)</option>
                  {states.map((s) => (
                    <option key={s} value={s}>{s}</option>
                  ))}
                </select>
              </div>

              <div className="hidden md:block w-px h-6 bg-black/10" />

              {/* Streams select — native <select> overlaid invisibly (accessible) */}
              <div className="relative flex-1">
                <div className="flex items-center gap-2 px-3 py-2 text-sm pointer-events-none select-none whitespace-nowrap">
                  <span>🏛</span>
                  <span className="truncate" style={{ color: T.ink }}>
                    {stream ? stream : 'All Streams'}
                  </span>
                  <I.ChevronDown size={14} className="shrink-0" color={C.muted} />
                </div>
                <select
                  value={stream}
                  onChange={(e) => goStream(e.target.value)}
                  aria-label="Filter by stream"
                  className="absolute inset-0 w-full h-full opacity-0 cursor-pointer bg-transparent"
                >
                  <option value="">All Streams</option>
                  {STREAMS.map((s) => (
                    <option key={s} value={s}>{s}</option>
                  ))}
                </select>
              </div>

              {/* Orange Search → (h-11, rounded-full) */}
              <button
                onClick={goSearch}
                className="h-11 shrink-0 rounded-full px-5 flex items-center justify-center gap-1.5 text-sm font-semibold text-white transition hover:opacity-90"
                style={{ background: T.action }}
              >
                Search
                <I.ArrowR size={15} />
              </button>
            </div>
          </div>

          {/* Trending searches — §6.1b image chips → /search?query=<chip> */}
          <div className="mt-5 flex flex-wrap items-center justify-center gap-2 text-sm">
            <span className="text-white/70 font-medium">Trending searches:</span>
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

          {/* CTA row */}
          <div className="mt-7 flex flex-wrap justify-center gap-3">
            <Btn
              tone="action"
              className="shadow-[0_10px_30px_rgba(255,102,0,0.45)]"
              onClick={() => router.push('/search')}
            >
              Explore 4,500+ Colleges
            </Btn>
            <Btn
              variant="outline"
              tone="trust"
              className="!bg-white/10 !border-white/30 !text-white"
              onClick={() => router.push('/search')}
            >
              Find My College ⚡
            </Btn>
          </div>

          {/* Stats band — §6.1b static brand copy.
              COMMENTED OUT 2026-09-11 (user request) — kept for future re-use.
              Values/labels: 98.4% Claim verification rate · 1.2M+ Admissions
              guided · ₹48 Cr+ Scholarships unlocked · 0 Hidden fees. */}
          {/* <div
            className="mt-9 max-w-5xl mx-auto grid grid-cols-2 md:grid-cols-4 rounded-2xl md:divide-x md:divide-white/15"
            style={{ background: 'rgba(255,255,255,0.10)', border: '1px solid rgba(255,255,255,0.15)' }}
          >
            {STATS.map(([num, label]) => (
              <div key={label} className="px-4 py-4 text-center">
                <p className="text-white font-black text-2xl md:text-3xl leading-none">{num}</p>
                <p className="text-white/70 text-xs mt-1.5">{label}</p>
              </div>
            ))}
          </div> */}
        </div>
      </section>

      {/* Popular colleges section — responsive grid */}
       <section className="py-10">
         <div className="max-w-6xl mx-auto px-4 sm:px-5 lg:px-6">
           <SectionHeader title="Popular colleges" onViewAll={() => router.push('/search')} />
         </div>
         {isLoading ? (
           <div className="flex gap-4 px-4 sm:px-5 lg:px-6 max-w-6xl mx-auto">
             {[0, 1, 2].map((i) => (
               <Skeleton key={i} className="h-44 w-64 shrink-0" />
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
           <CardRail>
             {colleges.map((c) => (
               <Card key={c.id} hover onClick={() => router.push(`/colleges/${c.id}`)} className="p-5 w-64 shrink-0 snap-start cursor-pointer flex flex-col gap-3">
                 <div className="flex items-center gap-2">
                   <div
                     className="w-9 h-9 rounded-lg flex items-center justify-center shrink-0"
                     style={{ background: T.trust }}
                   >
                     <I.Building size={16} color="#fff" />
                   </div>
                   <p className="font-semibold text-sm leading-tight line-clamp-1">{c.name}</p>
                 </div>
                 <p className="text-xs flex items-center gap-1" style={{ color: T.body }}>
                   <I.MapPin size={11} />
                   {c.city}, {c.state}
                 </p>
                 <Btn tone="action" className="w-full mt-auto" onClick={() => router.push(`/colleges/${c.id}`)}>
                   View College
                 </Btn>
               </Card>
             ))}
           </CardRail>
         )}
       </section>
    </>
  );
}
