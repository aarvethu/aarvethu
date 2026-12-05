// LandingConfusionBand — landing "Choosing the right college can be confusing"
// band (user-directed, 2026-10-04).
//
// Static section (no data fetch, no props) inserted directly below the "How it
// works" band. It is ISR-safe: the landing's server payloads (§6.1ah) are
// untouched — the only interactive piece is the client child LandingAskAGuide
// (the "Ask a Guide" capture, §6.1ap), which owns its own mutation and adds no
// landing fetch.
//
// Layout: a `rounded-[32px]` (the §3.8b page-level content-card radius) orange
// tint band, TWO columns at lg+ — copy left, illustration right — and a single
// stacked column below lg. The illustration is a plain next/image at its
// intrinsic 2045×769 ratio (`h-auto w-full`), so it is object-contain by
// construction and can never be cropped; a full illustration means no
// breakpoint ever slices a speech bubble. On phones the image wrapper carries a
// negative inline margin so the art is full-bleed while the band's rounded left
// corner is preserved; at lg+ the wrapper's margin resets so the art sits flush
// to the band's rounded right corner (matches the reference).
//
// Color: the band tint is derived from the action token (`#FF6600`) by
// appending alpha hex — `${T.action}14` etc. — so there is no new hex in page
// code (§3.8). Copy uses the Lumina content tokens. The band now carries a
// single conversion CTA — "Ask a Guide" — rendered by the client child
// LandingAskAGuide; it is an action surface and therefore allowed the action
// orange (§3.8a).
//
// See docs/client-web-architecture.md §6.1ao / §6.1ap and the §6.1c region table.
import Image from '@/compat/next-image';
import { T } from '@/lib/tokens';
import { LandingAskAGuide } from '@/components/landing-ask-a-guide';

export function LandingConfusionBand() {
  return (
    <section aria-labelledby="confusion-title" className="py-4 md:py-6">
      <div
        className="overflow-hidden rounded-[32px] py-8 pl-6 pr-6 sm:py-10 sm:pl-10 sm:pr-10 lg:grid lg:grid-cols-[minmax(0,1fr)_minmax(0,1.2fr)] lg:items-center lg:gap-12 lg:py-12 lg:pl-12 lg:pr-0"
        style={{
          background: `linear-gradient(135deg, ${T.action}14, ${T.action}08 55%, ${T.action}12)`,
        }}
      >
        <div>
          <h2 id="confusion-title" className="text-3xl font-extrabold leading-tight tracking-tight text-lumina-foreground sm:text-4xl">
            Choosing the right college can{' '}
            <span style={{ color: T.action }}>be confusing</span>
          </h2>
          <p className="mt-4 text-sm leading-relaxed text-lumina-muted-foreground sm:text-base">
            Different exams, countless options, unclear cutoffs, and so many questions. Don&apos;t
            worry — we&apos;re here to guide you at every step.
          </p>
          <LandingAskAGuide />
        </div>

        <div className="-mx-6 sm:-mx-10 lg:mx-0">
          <Image
            src="/images/landingpage-confused.webp"
            alt="A student surrounded by admission questions and options"
            width={2045}
            height={769}
            sizes="(min-width: 1024px) 48vw, 100vw"
            className="h-auto w-full"
          />
        </div>
      </div>
    </section>
  );
}