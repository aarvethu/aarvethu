// trust-panel.tsx — AARVETHU's structural-trust panel (user-directed decision,
// 2026-10-10; §6.1ar). The platform's one differentiated argument, rendered as a
// labelled proof panel instead of the plain paragraph it used to be on About:
// every claim names a mechanism.
//
// Card uses the 32px page-level scale (§3.8b); rows sit on the Lumina content
// tokens. Lumina classes only — no new hex (§3.8).
import type { ReactNode } from 'react';
import { StudentCard } from '@/components/ui/student-card';

export interface TrustProof {
  icon: ReactNode;
  title: string;
  description: string;
}

export function TrustPanel({
  headline,
  lead,
  proofs,
  badge,
}: {
  headline: string;
  lead?: ReactNode;
  proofs: TrustProof[];
  badge?: ReactNode;
}) {
  return (
    <StudentCard className="p-6 md:p-8">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 className="text-xl font-bold tracking-tight text-lumina-foreground md:text-2xl">
          {headline}
        </h2>
        {badge}
      </div>
      {lead && (
        <p className="mt-3 text-sm leading-relaxed text-lumina-muted-foreground md:text-base">
          {lead}
        </p>
      )}
      <div className="mt-6 grid gap-4 sm:grid-cols-2">
        {proofs.map((p) => (
          <div key={p.title} className="flex gap-3">
            <span className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-lumina-primary/10 text-lumina-primary">
              {p.icon}
            </span>
            <div>
              <p className="text-sm font-semibold text-lumina-foreground">{p.title}</p>
              <p className="mt-1 text-sm leading-relaxed text-lumina-muted-foreground">
                {p.description}
              </p>
            </div>
          </div>
        ))}
      </div>
    </StudentCard>
  );
}
