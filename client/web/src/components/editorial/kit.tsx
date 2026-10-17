// Editorial marketing kit — the shared building blocks for the public content
// pages (about, how-it-works, faqs, partner, legal, support). Cream canvas,
// display headings, one orange conversion action per view, blue for trust,
// mint for "verified/safe" and soft butter/peach/sky tiles for rhythm.
import type { ReactNode } from "react";
import { PAGE_CONTAINER } from "@/lib/tokens";

export type Tone = "blue" | "orange" | "mint" | "butter" | "peach" | "sky" | "ink";

export const TONE_TILE: Record<Tone, string> = {
  blue: "bg-ed-blue text-white",
  orange: "bg-ed-orange text-white",
  mint: "bg-ed-mint text-ed-mint-ink",
  butter: "bg-ed-butter text-ed-ink",
  peach: "bg-ed-peach text-ed-orange-deep",
  sky: "bg-ed-sky text-ed-blue",
  ink: "bg-ed-ink text-white",
};

export function EdPage({ children }: { children: ReactNode }) {
  return <div className="bg-ed-cream text-ed-ink">{children}</div>;
}

export function EdContainer({
  children,
  className = "",
}: {
  children: ReactNode;
  className?: string;
}) {
  return <div className={`${PAGE_CONTAINER} ${className}`}>{children}</div>;
}

export function Eyebrow({
  children,
  tone = "blue",
}: {
  children: ReactNode;
  tone?: "blue" | "orange" | "mint";
}) {
  const dot =
    tone === "orange" ? "bg-ed-orange" : tone === "mint" ? "bg-ed-mint-ink" : "bg-ed-blue";
  return (
    <span className="inline-flex items-center gap-2 rounded-full border border-ed-line bg-ed-paper px-3 py-1 text-[11px] font-bold uppercase tracking-[0.14em] text-ed-ink">
      <span className={`h-1.5 w-1.5 rounded-full ${dot}`} />
      {children}
    </span>
  );
}

export function EdButton({
  children,
  onClick,
  variant = "primary",
  type = "button",
  className = "",
  disabled,
  pressed,
  label,
}: {
  children: ReactNode;
  onClick?: () => void;
  variant?: "primary" | "secondary" | "ghost" | "light";
  type?: "button" | "submit";
  className?: string;
  disabled?: boolean;
  pressed?: boolean;
  label?: string;
}) {
  const styles = {
    primary: "bg-ed-orange text-ed-paper hover:bg-ed-orange-deep ed-button-shadow",
    secondary: "bg-ed-paper text-ed-ink border border-ed-line hover:border-ed-ink",
    ghost: "text-ed-blue hover:text-ed-blue-deep",
    light: "bg-ed-paper text-ed-ink hover:bg-ed-butter",
  }[variant];
  return (
    <button
      type={type}
      onClick={onClick}
      disabled={disabled}
      aria-pressed={pressed}
      aria-label={label}
      className={`inline-flex h-12 items-center justify-center gap-2 rounded-full px-6 text-sm font-semibold transition-all duration-200 active:scale-[0.98] focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-ed-blue disabled:cursor-not-allowed disabled:opacity-40 ${styles} ${className}`}
    >
      {children}
    </button>
  );
}

/**
 * Page headings open cold on the title, matching the landing hero pattern: the
 * `label` kicker is optional and omitted on public pages so nothing competes
 * above the h1. Supply it only where a kicker is genuinely wanted.
 */
export function EdHeading({
  label,
  title,
  lead,
  children,
}: {
  label?: string;
  title: string;
  lead?: ReactNode;
  children?: ReactNode;
}) {
  return (
    <header className="border-b border-ed-line py-10 md:py-14">
      <EdContainer>
        {label && (
          <p className="flex items-center gap-2 text-xs font-semibold uppercase text-ed-blue">
            <span className="h-1.5 w-1.5 rounded-full bg-ed-blue" />
            {label}
          </p>
        )}
        <h1
          className={`max-w-5xl font-display text-4xl font-bold leading-[1.08] tracking-normal text-ed-ink sm:text-5xl lg:text-6xl ${
            label ? "mt-5" : ""
          }`}
        >
          {title}
        </h1>
        {lead && (
          <p className="mt-5 max-w-2xl text-base leading-relaxed text-ed-body md:text-lg">{lead}</p>
        )}
        {children && <div className="mt-7">{children}</div>}
      </EdContainer>
    </header>
  );
}

export function EdDefinitions({
  items,
}: {
  items: { title: string; description: ReactNode; icon?: ReactNode }[];
}) {
  return (
    <dl className="border-t border-ed-line">
      {items.map((item) => (
        <div
          key={item.title}
          className="grid gap-3 border-b border-ed-line py-6 sm:grid-cols-[minmax(180px,0.7fr)_1.3fr] sm:gap-8"
        >
          <dt className="flex items-start gap-3 font-semibold text-ed-ink">
            {item.icon && <span className="shrink-0 text-ed-blue">{item.icon}</span>}
            {item.title}
          </dt>
          <dd className="text-sm leading-relaxed text-ed-body">{item.description}</dd>
        </div>
      ))}
    </dl>
  );
}

export function EdClosing({
  title,
  lead,
  action,
  onAction,
}: {
  title: string;
  lead: string;
  action: string;
  onAction: () => void;
}) {
  return (
    <section className="border-t border-ed-line bg-ed-sky/40 py-10 md:py-14">
      <EdContainer className="flex flex-col items-start justify-between gap-6 md:flex-row md:items-center">
        <div>
          <h2 className="font-display text-2xl font-bold text-ed-ink md:text-3xl">{title}</h2>
          <p className="mt-2 max-w-xl text-sm leading-relaxed text-ed-body">{lead}</p>
        </div>
        <EdButton onClick={onAction}>
          {action}
          <span aria-hidden>↗</span>
        </EdButton>
      </EdContainer>
    </section>
  );
}

/** Split hero: copy left, illustration right in a soft framed panel. */
export function EdHero({
  eyebrow,
  title,
  highlight,
  lead,
  image,
  imageAlt,
  actions,
  meta,
  tone = "sky",
}: {
  /** Optional kicker pill; omitted on public heroes so the h1 leads cold. */
  eyebrow?: string;
  title: string;
  /** Trailing words rendered with the butter highlighter. */
  highlight?: string;
  lead?: ReactNode;
  /** A URL string, or a static import (next/image hands back StaticImageData). */
  image: string | { src: string };
  imageAlt: string;
  actions?: ReactNode;
  meta?: ReactNode;
  tone?: Tone;
}) {
  return (
    <header className="relative overflow-hidden pt-4 pb-14 md:pt-8 md:pb-20">
      <div className="ed-grain pointer-events-none absolute inset-0 opacity-60" />
      <EdContainer className="relative grid items-center gap-10 lg:grid-cols-[1.05fr_1fr] lg:gap-16">
        <div className="ed-rise">
          {eyebrow && <Eyebrow>{eyebrow}</Eyebrow>}
          <h1
            className={`font-display text-4xl font-extrabold leading-[1.04] tracking-tight text-ed-ink sm:text-5xl lg:text-[3.6rem] ${
              eyebrow ? "mt-5" : ""
            }`}
          >
            {title}
            {highlight && (
              <>
                {" "}
                <span className="ed-underline whitespace-nowrap">{highlight}</span>
              </>
            )}
          </h1>
          {lead && (
            <p className="mt-5 max-w-xl text-base leading-relaxed text-ed-body md:text-lg">
              {lead}
            </p>
          )}
          {actions && <div className="mt-8 flex flex-wrap items-center gap-3">{actions}</div>}
          {meta && <div className="mt-6 flex flex-wrap items-center gap-2">{meta}</div>}
        </div>
        <div className="ed-rise ed-rise-2 relative">
          <div
            className={`absolute -inset-3 rotate-2 rounded-[2.25rem] ${TONE_TILE[tone]} opacity-70`}
          />
          <div className="relative overflow-hidden rounded-[2rem] border border-ed-line bg-ed-cream">
            <img
              src={typeof image === 'string' ? image : image.src}
              alt={imageAlt}
              width={1200}
              height={1000}
              className="aspect-[6/5] w-full object-cover"
            />
          </div>
        </div>
      </EdContainer>
    </header>
  );
}

export function EdSection({
  eyebrow,
  title,
  lead,
  children,
  band = false,
  align = "left",
  id,
}: {
  eyebrow?: string;
  title?: ReactNode;
  lead?: ReactNode;
  children: ReactNode;
  /** Paint the section on the deeper sand band for rhythm. */
  band?: boolean;
  align?: "left" | "center";
  id?: string;
}) {
  const center = align === "center";
  return (
    <section id={id} className={`py-16 md:py-24 ${band ? "bg-ed-sand/60" : ""}`}>
      <EdContainer>
        {(eyebrow || title || lead) && (
          <div
            className={`mb-10 md:mb-14 ${center ? "mx-auto max-w-2xl text-center" : "max-w-2xl"}`}
          >
            {eyebrow && <Eyebrow>{eyebrow}</Eyebrow>}
            {title && (
              <h2 className="mt-4 font-display text-3xl font-bold leading-tight tracking-tight text-ed-ink md:text-[2.6rem]">
                {title}
              </h2>
            )}
            {lead && <p className="mt-4 text-base leading-relaxed text-ed-body">{lead}</p>}
          </div>
        )}
        {children}
      </EdContainer>
    </section>
  );
}

export type EdFeature = { icon: ReactNode; title: string; description: string; tone?: Tone };

/** Card grid with tinted icon tiles. */
export function EdFeatureGrid({ items, columns = 3 }: { items: EdFeature[]; columns?: 2 | 3 | 4 }) {
  const cols = {
    2: "md:grid-cols-2",
    3: "md:grid-cols-2 lg:grid-cols-3",
    4: "md:grid-cols-2 lg:grid-cols-4",
  }[columns];
  const tones: Tone[] = ["sky", "mint", "butter", "peach"];
  return (
    <div className={`grid gap-4 md:gap-5 ${cols}`}>
      {items.map((f, i) => (
        <article key={f.title} className="ed-card ed-lift p-6 md:p-7">
          <div
            className={`flex h-12 w-12 items-center justify-center rounded-2xl ${TONE_TILE[f.tone ?? tones[i % tones.length]]}`}
          >
            {f.icon}
          </div>
          <h3 className="mt-5 font-display text-lg font-bold text-ed-ink">{f.title}</h3>
          <p className="mt-2 text-sm leading-relaxed text-ed-body">{f.description}</p>
        </article>
      ))}
    </div>
  );
}

/** Dark ink trust slab — calm, high-contrast proof points. */
export function EdTrustSlab({
  title,
  lead,
  proofs,
}: {
  title: string;
  lead: string;
  proofs: { icon: ReactNode; title: string; description: string }[];
}) {
  return (
    <div className="relative overflow-hidden rounded-[2rem] bg-ed-ink p-8 text-white md:p-14">
      <div className="pointer-events-none absolute -right-24 -top-24 h-72 w-72 rounded-full bg-ed-blue/40 blur-3xl" />
      <div className="relative grid gap-10 lg:grid-cols-[0.9fr_1.4fr]">
        <div>
          <span className="inline-flex items-center gap-2 rounded-full bg-white/10 px-3 py-1 text-[11px] font-bold uppercase tracking-[0.14em] text-ed-mint">
            <span className="h-1.5 w-1.5 rounded-full bg-ed-mint" /> Our rules
          </span>
          <h2 className="mt-4 font-display text-3xl font-bold leading-tight md:text-4xl">
            {title}
          </h2>
          <p className="mt-4 leading-relaxed text-white/70">{lead}</p>
        </div>
        <div className="grid gap-px overflow-hidden rounded-2xl bg-white/10 sm:grid-cols-2">
          {proofs.map((p) => (
            <div key={p.title} className="bg-ed-ink p-6">
              <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-ed-mint text-ed-mint-ink">
                {p.icon}
              </div>
              <h3 className="mt-4 font-semibold">{p.title}</h3>
              <p className="mt-2 text-sm leading-relaxed text-white/65">{p.description}</p>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}

/** Closing call to action on the brand blue. */
export function EdCta({
  title,
  lead,
  actionLabel,
  onAction,
  secondaryLabel,
  onSecondary,
}: {
  title: string;
  lead: string;
  actionLabel: string;
  onAction: () => void;
  secondaryLabel?: string;
  onSecondary?: () => void;
}) {
  return (
    <section className="pb-20 md:pb-28">
      <EdContainer>
        <div className="relative overflow-hidden rounded-[2rem] bg-ed-blue px-8 py-12 text-white md:px-14 md:py-16">
          <div className="pointer-events-none absolute -bottom-20 -right-10 h-64 w-64 rounded-full bg-ed-orange/40 blur-3xl" />
          <div className="pointer-events-none absolute -left-10 -top-16 h-52 w-52 rounded-full bg-white/10 blur-2xl" />
          <div className="relative flex flex-col items-start justify-between gap-8 md:flex-row md:items-center">
            <div className="max-w-xl">
              <h2 className="font-display text-3xl font-bold leading-tight md:text-4xl">{title}</h2>
              <p className="mt-3 text-white/80">{lead}</p>
            </div>
            <div className="flex flex-wrap gap-3">
              <EdButton onClick={onAction}>{actionLabel}</EdButton>
              {secondaryLabel && onSecondary && (
                <EdButton variant="light" onClick={onSecondary}>
                  {secondaryLabel}
                </EdButton>
              )}
            </div>
          </div>
        </div>
      </EdContainer>
    </section>
  );
}
