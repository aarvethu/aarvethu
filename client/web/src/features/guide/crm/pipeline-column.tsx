import type { ReactNode } from "react";

export function PipelineColumn({
  label,
  count,
  children,
}: {
  label: string;
  count: number;
  children: ReactNode;
}) {
  return (
    <section
      aria-label={`${label}, ${count} ${count === 1 ? "student" : "students"}`}
      className="flex w-72 shrink-0 flex-col rounded-2xl border border-lumina-border bg-lumina-secondary p-3"
    >
      <header className="mb-2 flex items-baseline justify-between px-1">
        <h3 className="text-xs font-bold uppercase tracking-wide text-lumina-muted-foreground">{label}</h3>
        <span className="text-xs font-medium text-lumina-muted-foreground">{count}</span>
      </header>
      <div className="flex-1 space-y-2 overflow-y-auto">{children}</div>
    </section>
  );
}
