// cta-band.tsx — the ONE closing CTA band for public pages (user-directed
// decision, 2026-10-10; §6.1ar). Replaces About's off-scale `rounded-3xl` navy
// gradient. A 32px-radius neutral band (the page-level content scale, §3.8b)
// tinted from the Lumina muted token — no new hex (§3.8). Headline + lead + a
// single orange conversion button (the platform default, §3.8a).
import type { ReactNode } from 'react';
import { Btn } from '@/components/ui';

export function CtaBand({
  title,
  lead,
  actionLabel,
  onAction,
  children,
}: {
  title: string;
  lead?: ReactNode;
  actionLabel: string;
  onAction: () => void;
  children?: ReactNode;
}) {
  return (
    <div className="rounded-[32px] bg-lumina-muted p-8 text-center md:p-12">
      <h2 className="text-2xl font-extrabold tracking-tight text-lumina-foreground md:text-3xl">
        {title}
      </h2>
      {lead && (
        <p className="mx-auto mt-2 max-w-xl text-sm leading-relaxed text-lumina-muted-foreground md:text-base">
          {lead}
        </p>
      )}
      <div className="mt-6">
        {/* Primitive 5 — the band's one conversion CTA is the only magnetic
            target on a public page: a subtle pull, never on a destructive act. */}
        <Btn magnetic onClick={onAction}>{actionLabel}</Btn>
      </div>
      {children}
    </div>
  );
}
