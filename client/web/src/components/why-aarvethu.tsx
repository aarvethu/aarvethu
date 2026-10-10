// WhyAarvethu — landing "Why AARVETHU?" section (user-directed, 2026-10-09).
//
// Static section (no data fetch, no props, no state) inserted between the "How it
// works" band and the "Confusion" band. It is ISR-safe: the landing's server
// payloads (§6.1ah) are untouched — nothing here fetches, and the only
// interactive elements are two in-page anchor links.
//
// Deliberately different from how-it-works.tsx (§6.1am): four separate white
// StudentCards in a plain grid, no timeline, no rail, no numbered tiles, no
// framer-motion. Color stays on the default Lumina green — the icon chips are
// `bg-lumina-primary/10` / `text-lumina-primary` and no `.hiw-trust` override is
// applied, so the two bands read as distinct. No new hex in page code (§3.8).
//
// Cards 3 and 4 are real in-page anchors: #learning-partners exists (§6.1y) and
// #career-partners is added to the Career Partners rail wrapper in
// app/landing-view.tsx. Cards 1 and 2 are non-interactive (no fabricated routes).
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
  href?: string;
}[] = [
  {
    key: 'paperless',
    title: 'Paperless admission',
    description: 'Apply, upload documents and track everything online, without printing or queues.',
    icon: <I.File size={20} />,
  },
  {
    key: 'hassle-free',
    title: 'Hassle-free admission',
    description: 'One guided flow from search to seat confirmation, with live status at every step.',
    icon: <I.CheckCircle size={20} />,
  },
  {
    key: 'learning',
    title: 'Expand your career with Learning Partners',
    description: "Build in-demand skills with AARVETHU's learning partners while you apply.",
    icon: <I.BookOpen size={20} />,
    href: '#learning-partners',
  },
  {
    key: 'career',
    title: 'Plan your career with Career Partners',
    description: "Get guidance and opportunities from AARVETHU's career partners.",
    icon: <I.Briefcase size={20} />,
    href: '#career-partners',
  },
];

export function WhyAarvethu() {
  return (
    <section aria-labelledby="why-title" className="py-4 md:py-6">
      <header className="mx-auto max-w-2xl text-center">
        <p className="text-xs font-bold uppercase tracking-widest text-lumina-primary">
          Why AARVETHU?
        </p>
        <h2 id="why-title" className="type-h2 mt-2 text-lumina-foreground">
          Built for admissions decisions you can trust.
        </h2>
        <p className="mt-2 text-sm leading-relaxed text-lumina-muted-foreground">
          Discover verified colleges, compare them on real data, and apply through a guided process.
        </p>
      </header>

      <div className="mt-8 grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {REASONS.map((reason) => {
          const body = (
            <>
              <span className="grid h-11 w-11 place-items-center rounded-xl bg-lumina-primary/10 text-lumina-primary">
                {reason.icon}
              </span>
              <p className="mt-4 text-base font-semibold text-lumina-foreground">
                {reason.title}
              </p>
              <p className="mt-1.5 text-sm leading-relaxed text-lumina-muted-foreground">
                {reason.description}
              </p>
            </>
          );

          return reason.href ? (
            <a key={reason.key} href={reason.href} className="block h-full">
              <StudentCard hover className="h-full p-6">
                {body}
              </StudentCard>
            </a>
          ) : (
            <StudentCard key={reason.key} className="h-full p-6">
              {body}
            </StudentCard>
          );
        })}
      </div>
    </section>
  );
}
