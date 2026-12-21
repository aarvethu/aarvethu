"use client";
import { useCallback, useEffect, useMemo, useRef } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { useToast } from "@/lib/toast-context";
import { useCRM, useMoveStage, type CRMStage } from "../hooks";
import { PHASES, STAGE_LABEL, phaseOf } from "../crm/helpers";
import { PipelineColumn } from "../crm/pipeline-column";
import { StudentDetail } from "../crm/student-detail";
import { StudentLeadRow } from "../crm/student-lead-row";
import { StudentList } from "../crm/student-list";

type View = "today" | "all" | "pipeline";

const VIEWS: { key: View; label: string }[] = [
  { key: "today", label: "Today" },
  { key: "all", label: "All students" },
  { key: "pipeline", label: "Pipeline" },
];

export function CRMTab() {
  const router = useRouter();
  const params = useSearchParams();
  const { notify: toast } = useToast();
  const list = useCRM();
  const move = useMoveStage();
  const students = useMemo(() => list.data?.students ?? [], [list.data]);
  const selected = params.get("student") ?? undefined;
  const viewParam = params.get("view");
  const view: View = viewParam === "all" || viewParam === "pipeline" ? viewParam : "today";
  const tabRef = useRef<HTMLButtonElement>(null);

  const setParam = useCallback(
    (patch: { view?: View; student?: string | null }) => {
      const next = new URLSearchParams(params.toString());
      if (patch.view) next.set("view", patch.view);
      if (patch.student !== undefined) {
        if (patch.student) next.set("student", patch.student);
        else next.delete("student");
      }
      router.replace(`?${next.toString()}`, { scroll: false });
    },
    [params, router],
  );

  useEffect(() => {
    if (!list.isLoading && !list.error && selected && !students.some((s) => s.id === selected)) {
      // Stale deep link: the student is gone, fall back to the list.
      setParam({ student: null });
    }
  }, [list.error, list.isLoading, selected, setParam, students]);

  const onSelectView = (v: View) => setParam({ view: v, student: null });

  const onTabKeyDown = (e: React.KeyboardEvent) => {
    const idx = VIEWS.findIndex((v) => v.key === view);
    if (e.key === "ArrowRight" || e.key === "ArrowLeft") {
      e.preventDefault();
      const dir = e.key === "ArrowRight" ? 1 : -1;
      onSelectView(VIEWS[(idx + dir + VIEWS.length) % VIEWS.length].key);
      tabRef.current?.focus();
    }
  };

  const moveTo = (id: string, to: CRMStage) => {
    move.mutate(
      { id, stage: to },
      {
        onSuccess: () =>
          toast(
            to === "won" || to === "lost"
              ? `Marked ${STAGE_LABEL[to]}.`
              : `Moved to ${STAGE_LABEL[to]} · follow-up set two days out.`,
            "success",
          ),
        onError: (e) => toast(e instanceof Error ? e.message : "Could not move the student.", "error"),
      },
    );
  };

  if (selected) {
    return <StudentDetail studentId={selected} onBack={() => setParam({ student: null })} />;
  }

  const error = list.error;

  return (
    <div className="space-y-5">
      <div
        role="tablist"
        aria-label="Students view"
        onKeyDown={onTabKeyDown}
        className="inline-flex rounded-full border border-lumina-border bg-lumina-card p-1"
      >
        {VIEWS.map((v) => (
          <button
            key={v.key}
            ref={v.key === view ? tabRef : undefined}
            role="tab"
            type="button"
            aria-selected={view === v.key}
            tabIndex={view === v.key ? 0 : -1}
            onClick={() => onSelectView(v.key)}
            className={`min-h-[40px] rounded-full px-4 py-1.5 text-sm font-medium transition-colors duration-150 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-lumina-primary motion-reduce:transition-none ${
              view === v.key
                ? "bg-lumina-primary text-white"
                : "text-lumina-muted-foreground hover:text-lumina-foreground"
            }`}
          >
            {v.label}
          </button>
        ))}
      </div>

      {view === "pipeline" ? (
        <>
          <p className="rounded-2xl border border-dashed border-lumina-border bg-lumina-card px-4 py-3 text-sm text-lumina-muted-foreground lg:hidden">
            The pipeline board needs a wider screen. Open <strong>All students</strong> on this device, or resize the window.
          </p>
          <div className="hidden gap-3 overflow-x-auto pb-3 lg:flex">
            {PHASES.map((p) => {
              const group = students.filter((s) => phaseOf(s.stage) === p.key);
              return (
                <PipelineColumn key={p.key} label={p.label} count={group.length}>
                  {group.map((s) => (
                    <StudentLeadRow
                      key={s.id}
                      student={s}
                      onOpen={() => setParam({ student: s.id })}
                      onMoveNext={moveTo}
                    />
                  ))}
                </PipelineColumn>
              );
            })}
          </div>
        </>
      ) : (
        <StudentList
          view={view}
          students={students}
          loading={list.isLoading}
          error={error}
          onRetry={() => list.refetch()}
          selectedId={selected}
          onSelect={(id) => setParam({ student: id })}
        />
      )}
    </div>
  );
}
