"use client";
import { Btn } from "@/components/ui";
import { StudentBadge } from "@/components/ui/student-feedback";
import type { CRMStudent } from "../hooks";
import { STAGE_LABEL, dueInfo, nextStage, relativeTime } from "./helpers";

export function StudentLeadRow({
  student,
  selected = false,
  onOpen,
  onMoveNext,
}: {
  student: CRMStudent;
  selected?: boolean;
  onOpen: () => void;
  onMoveNext: (id: string, to: NonNullable<ReturnType<typeof nextStage>>) => void;
}) {
  const to = nextStage(student.stage);
  const due = dueInfo(student);
  return (
    <div
      className={`rounded-2xl border bg-lumina-card p-3 transition-colors duration-150 motion-reduce:transition-none ${
        selected ? "border-lumina-primary" : "border-lumina-border"
      }`}
    >
      <button
        type="button"
        onClick={onOpen}
        aria-current={selected ? "true" : undefined}
        className="w-full rounded-xl text-left focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-lumina-primary"
      >
        <div className="flex flex-wrap items-center gap-2">
          <span className="truncate text-sm font-semibold text-lumina-foreground">{student.student_name}</span>
          <StudentBadge variant={due.tone === "danger" ? "danger" : due.tone === "warning" ? "warning" : "info"}>
            {STAGE_LABEL[student.stage]}
          </StudentBadge>
        </div>
        <p className="mt-1 truncate text-xs text-lumina-muted-foreground">
          {student.last_event || "Enrolled from a guidance request"}
          {student.last_event_at ? ` · ${relativeTime(student.last_event_at)}` : ""}
        </p>
        <p
          className={`mt-1 text-xs font-medium ${
            due.tone === "danger"
              ? "text-red-700 dark:text-red-300"
              : due.tone === "warning"
                ? "text-amber-700 dark:text-amber-300"
                : "text-lumina-muted-foreground"
          }`}
        >
          {due.text}
        </p>
      </button>
      {to && (
        <Btn size="sm" variant="outline" className="mt-2 w-full" onClick={() => onMoveNext(student.id, to)}>
          Move to {STAGE_LABEL[to]}
        </Btn>
      )}
    </div>
  );
}
