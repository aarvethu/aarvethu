import type { ReactNode } from "react";
import type { CRMStage } from "../hooks";
export function PipelineColumn({
  stage,
  children,
  onDrop,
}: {
  stage: CRMStage;
  children: ReactNode;
  onDrop: (stage: CRMStage, id: string) => void;
}) {
  return (
    <section
      className="min-h-56 w-72 shrink-0 rounded-2xl bg-lumina-secondary p-3"
      onDragOver={(e) => e.preventDefault()}
      onDrop={(e) => onDrop(stage, e.dataTransfer.getData("text/crm-id"))}
    >
      <h3 className="mb-3 text-[11px] font-bold uppercase tracking-wide">
        {stage.replaceAll("_", " ")}
      </h3>
      <div className="space-y-3">{children}</div>
    </section>
  );
}
