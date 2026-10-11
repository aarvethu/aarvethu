// WhyAarvethu — landing "Why AARVETHU?" section (user-directed, 2026-10-09;
// blue no-hover cards + 2-line type-h1 header, user-directed 2026-10-11).
//
// Static section (no data fetch, no props, no state) inserted between the "How it
// works" band and the "Confusion" band. It is ISR-safe: the landing's server
// payloads (§6.1ah) are untouched — nothing here fetches and no card is
// interactive.
//
// User-directed deviation (2026-10-11): the four cards are now SOLID royal blue
// (the section carries `.hiw-trust`, the same scope mechanism as the How-it-works
// band, §3.8 — `hsl(var(--lumina-primary))` resolves to T.trust #0052CC with zero
// new hex), the small top-stacked icon chip became a larger left-aligned tile
// (h-14 w-14, icon 26) and the hover lift / anchor links were removed. The
// #learning-partners / #career-partners anchors remain on the rail wrappers in
// app/landing-view.tsx, so those deep links still resolve.
//
// See docs/client-web-architecture.md §6.1aq and the §6.1c region table.
import type { ReactNode } from 'react';
import { StudentCard } from '@/components/ui/student-card';
import { I } from '@/components/ui/icons';

const REASONS: {
  key: string;
  title: string;
  description: string;
  icon: ReactNode;
}[] = [
  {
    key: 'paperless',
    title: 'Paperless admission',
    description: 'Apply, upload documents and track everything online, without printing or queues.',
    icon: <I.File size={26} />,
  },
  {
    key: 'hassle-free',
    title: 'Hassle-free admission',
    description: 'One guided flow from search to seat confirmation, with live status at every step.',
    icon: <I.CheckCircle size={26} />,
  },
  {
    key: 'learning',
    title: 'Expand your career with Learning Partners',
    description: "Build in-demand skills with AARVETHU's learning partners while you apply.",
    icon: <I.BookOpen size={26} />,
  },
  {
    key: 'career',
    title: 'Plan your career with Career Partners',
    description: "Get guidance and opportunities from AARVETHU's career partners.",
    icon: <I.Briefcase size={26} />,
  },
];

export function WhyAarvethu() {
  return (
    <section aria-labelledby="why-title" className="hiw-trust py-4 md:py-6">
      <header className="mx-auto max-w-2xl text-center">
        <h2 id="why-title" className="type-h1 text-lumina-foreground">
          Why AARVETHU?
        </h2>
        <p className="mt-2 text-base leading-relaxed text-lumina-muted-foreground">
          Built for admissions decisions you can trust.
        </p>
      </header>

      <div className="mt-8 grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {REASONS.map((reason) => (
          <StudentCard
            key={reason.key}
            className="h-full p-6"
            style={{ background: 'hsl(var(--lumina-primary))', color: 'white' }}
          >
            <div className="flex items-start gap-4">
              <span className="grid h-14 w-14 shrink-0 place-items-center rounded-xl bg-white/15 text-white">
                {reason.icon}
              </span>
              <div className="min-w-0">
                <p className="text-base font-semibold text-white">{reason.title}</p>
                <p className="mt-1.5 text-sm leading-relaxed text-white/80">{reason.description}</p>
              </div>
            </div>
          </StudentCard>
        ))}
      </div>
    </section>
  );
}
