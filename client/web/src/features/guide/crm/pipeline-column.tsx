import type { ReactNode } from "react";
import type { CRMStage } from "../hooks";

export function PipelineColumn({
  stage,
  children,
  isOver,
  onHover,
  onLeave,
  onDrop,
}: {
  stage: CRMStage;
  children: ReactNode;
  isOver?: boolean;
  onHover?: (stage: CRMStage) => void;
  onLeave?: (stage: CRMStage) => void;
  onDrop: (stage: CRMStage, id: string) => void;
}) {
  // Drop target (user-directed 2026-12-14): the column answers drag-over with a
  // tinted ring so the destination is legible mid-drag.
  return (
    <section
      className={`min-h-56 w-72 shrink-0 rounded-2xl p-[var(--aur-s-3)] transition-colors ${
        isOver ? "bg-lumina-primary/10 ring-2 ring-lumina-primary/40" : "bg-lumina-secondary"
      }`}
      onDragOver={(e) => {
        e.preventDefault();
        onHover?.(stage);
      }}
      onDragLeave={() => onLeave?.(stage)}
      onDrop={(e) => {
        e.preventDefault();
        onDrop(stage, e.dataTransfer.getData("text/crm-id"));
      }}
    >
      <h3 className="mb-[var(--aur-s-3)] text-[11px] font-bold uppercase tracking-wide">
        {stage.replaceAll("_", " ")}
      </h3>
      <div className="space-y-[var(--aur-s-3)]">{children}</div>
    </section>
  );
}
