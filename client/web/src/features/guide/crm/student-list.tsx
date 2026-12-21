"use client";
import { useMemo, useState } from "react";
import { Btn, TInput } from "@/components/ui";
import { StudentBadge, StudentInlineError, StudentSkeleton } from "@/components/ui/student-feedback";
import { I } from "@/components/ui/icons";
import type { CRMStage, CRMStudent } from "../hooks";
import {
  PHASES,
  STAGE_LABEL,
  dueInfo,
  isOpen,
  phaseLabel,
  phaseOf,
  relativeTime,
  sortForList,
  todayGroups,
  type PhaseKey,
} from "./helpers";

const CHIP_VARIANT: Record<CRMStage, "info" | "warning" | "success" | "danger"> = {
  new: "info",
  contacted: "info",
  profile: "info",
  forms: "warning",
  submitted: "warning",
  payment_pending: "warning",
  locked: "success",
  won: "success",
  lost: "danger",
};

function StudentRow({
  student,
  selected,
  onSelect,
}: {
  student: CRMStudent;
  selected: boolean;
  onSelect: (id: string) => void;
}) {
  const due = dueInfo(student);
  const event = student.last_event || "Enrolled from a guidance request";
  const eventAt = student.last_event_at || student.last_activity_at;
  return (
    <li>
      <button
        type="button"
        onClick={() => onSelect(student.id)}
        aria-current={selected ? "true" : undefined}
        className={`group flex min-h-[44px] w-full items-center gap-3 rounded-2xl border px-4 py-3 text-left transition-colors duration-150 motion-reduce:transition-none focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-lumina-primary ${
          selected
            ? "border-lumina-primary bg-lumina-secondary"
            : "border-lumina-border bg-lumina-card hover:bg-lumina-secondary"
        }`}
      >
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-2">
            <span className="truncate text-sm font-semibold text-lumina-foreground">
              {student.student_name}
            </span>
            <StudentBadge variant={CHIP_VARIANT[student.stage]}>{STAGE_LABEL[student.stage]}</StudentBadge>
          </div>
          <p className="mt-1 truncate text-xs text-lumina-muted-foreground">
            {event}
            {eventAt ? ` · ${relativeTime(eventAt)}` : ""}
          </p>
        </div>
        <div className="hidden shrink-0 md:block">
          <span
            className={`inline-flex items-center gap-1.5 text-xs font-medium ${
              due.tone === "danger"
                ? "text-red-700 dark:text-red-300"
                : due.tone === "warning"
                  ? "text-amber-700 dark:text-amber-300"
                  : "text-lumina-muted-foreground"
            }`}
          >
            {due.tone !== "neutral" && <I.Alert size={14} aria-hidden="true" />}
            {due.tone === "neutral" && <I.Calendar size={14} aria-hidden="true" />}
            {due.text}
          </span>
        </div>
        <I.ChevronRight size={16} aria-hidden="true" className="shrink-0 text-lumina-muted-foreground" />
      </button>
    </li>
  );
}

function RowSkeleton() {
  return (
    <div className="flex items-center gap-3 rounded-2xl border border-lumina-border bg-lumina-card px-4 py-4">
      <div className="flex-1 space-y-2">
        <StudentSkeleton className="h-4 w-40" />
        <StudentSkeleton className="h-3 w-56 max-w-full" />
      </div>
      <StudentSkeleton className="hidden h-3 w-24 md:block" />
    </div>
  );
}

export function StudentList({
  view,
  students,
  loading,
  error,
  onRetry,
  selectedId,
  onSelect,
}: {
  view: "today" | "all";
  students: CRMStudent[];
  loading: boolean;
  error: Error | null;
  onRetry: () => void;
  selectedId?: string;
  onSelect: (id: string) => void;
}) {
  const [query, setQuery] = useState("");
  const [phase, setPhase] = useState<"all" | PhaseKey>("all");

  const groups = useMemo(() => (view === "today" ? todayGroups(students) : []), [students, view]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return sortForList(
      students.filter((s) => {
        if (phase !== "all" && phaseOf(s.stage) !== phase) return false;
        if (!q) return true;
        return s.student_name.toLowerCase().includes(q) || s.student_email.toLowerCase().includes(q);
      }),
    );
  }, [phase, query, students]);

  if (loading) {
    return (
      <div className="space-y-3" aria-label="Loading students" aria-busy="true">
        <StudentSkeleton className="h-6 w-48" />
        <RowSkeleton />
        <RowSkeleton />
        <RowSkeleton />
      </div>
    );
  }

  if (error) {
    return (
      <div className="space-y-3">
        <StudentInlineError>Could not load your students. {error.message}</StudentInlineError>
        <Btn variant="outline" onClick={onRetry}>
          <I.Rotate size={16} aria-hidden="true" /> Retry
        </Btn>
      </div>
    );
  }

  if (!students.length) {
    return (
      <div className="rounded-2xl border border-dashed border-lumina-border bg-lumina-card px-6 py-10 text-center">
        <I.Users size={28} aria-hidden="true" className="mx-auto text-lumina-muted-foreground" />
        <h2 className="mt-3 text-base font-semibold text-lumina-foreground">No students yet</h2>
        <p className="mx-auto mt-1 max-w-sm text-sm text-lumina-muted-foreground">
          Accept a guidance request from the Leads tab and the student appears here with a next step to plan.
        </p>
      </div>
    );
  }

  if (view === "today") {
    const open = students.filter((s) => isOpen(s.stage)).length;
    return (
      <div className="space-y-6">
        <div>
          <h1 className="text-xl font-semibold tracking-tight text-lumina-foreground">Today</h1>
          <p className="mt-1 text-sm text-lumina-muted-foreground">
            {open === 0
              ? "Every open student is closed out. Nice work."
              : `${open} open ${open === 1 ? "student" : "students"} · ${groups[0]?.students.length ? `${groups[0].students.length} need attention first` : "nothing overdue"}`}
          </p>
        </div>
        {groups.length === 0 ? (
          <div className="rounded-2xl border border-dashed border-lumina-border bg-lumina-card px-6 py-10 text-center">
            <I.Check size={28} aria-hidden="true" className="mx-auto text-lumina-muted-foreground" />
            <h2 className="mt-3 text-base font-semibold text-lumina-foreground">Nothing is due today</h2>
            <p className="mx-auto mt-1 max-w-sm text-sm text-lumina-muted-foreground">
              Your open students are all marked Won or Lost.
            </p>
          </div>
        ) : (
          groups.map((g) => (
            <section key={g.key} aria-labelledby={`today-${g.key}`}>
              <div className="mb-2 flex items-baseline justify-between gap-3">
                <h2 id={`today-${g.key}`} className="text-xs font-bold uppercase tracking-wide text-lumina-muted-foreground">
                  {g.title} · {g.students.length}
                </h2>
              </div>
              <p className="mb-2 text-xs text-lumina-muted-foreground">{g.hint}</p>
              <ul className="space-y-2">
                {g.students.map((s) => (
                  <StudentRow key={s.id} student={s} selected={selectedId === s.id} onSelect={onSelect} />
                ))}
              </ul>
            </section>
          ))
        )}
      </div>
    );
  }

  return (
    <div className="space-y-5">
      <div>
        <h1 className="text-xl font-semibold tracking-tight text-lumina-foreground">All students</h1>
        <p className="mt-1 text-sm text-lumina-muted-foreground">
          {students.length} {students.length === 1 ? "student" : "students"} in your guidance list.
        </p>
      </div>
      <div className="space-y-3">
        <div>
          <label htmlFor="crm-search" className="mb-1 block text-xs font-medium text-lumina-muted-foreground">
            Search students
          </label>
          <TInput
            id="crm-search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Name or email"
          />
        </div>
        <div role="group" aria-label="Filter by phase" className="flex flex-wrap gap-2">
          {[{ key: "all" as const, label: "All" }, ...PHASES.map((p) => ({ key: p.key, label: p.label }))].map((p) => (
            <button
              key={p.key}
              type="button"
              aria-pressed={phase === p.key}
              onClick={() => setPhase(p.key)}
              className={`min-h-[36px] rounded-full border px-3 py-1.5 text-xs font-medium transition-colors duration-150 motion-reduce:transition-none focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-lumina-primary ${
                phase === p.key
                  ? "border-lumina-primary bg-lumina-primary text-white"
                  : "border-lumina-border bg-lumina-card text-lumina-foreground hover:bg-lumina-secondary"
              }`}
            >
              {p.label}
            </button>
          ))}
        </div>
      </div>
      {filtered.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-lumina-border bg-lumina-card px-6 py-8 text-center">
          <p className="text-sm font-medium text-lumina-foreground">No students match that filter</p>
          <p className="mt-1 text-sm text-lumina-muted-foreground">Try a different name, email or phase.</p>
          <Btn
            className="mt-3"
            variant="outline"
            onClick={() => {
              setQuery("");
              setPhase("all");
            }}
          >
            Clear filters
          </Btn>
        </div>
      ) : (
        <ul className="space-y-2">
          {filtered.map((s) => (
            <StudentRow key={s.id} student={s} selected={selectedId === s.id} onSelect={onSelect} />
          ))}
        </ul>
      )}
    </div>
  );
}
