import type { CRMStage, CRMStudent } from "../hooks";

export type PhaseKey = "new" | "talking" | "applying" | "payment" | "done";

export const PHASES: { key: PhaseKey; label: string; stages: CRMStage[] }[] = [
  { key: "new", label: "New", stages: ["new"] },
  { key: "talking", label: "Talking", stages: ["contacted", "profile"] },
  { key: "applying", label: "Applying", stages: ["forms", "submitted"] },
  { key: "payment", label: "Payment", stages: ["payment_pending", "locked"] },
  { key: "done", label: "Done", stages: ["won", "lost"] },
];

export const STAGE_LABEL: Record<CRMStage, string> = {
  new: "New",
  contacted: "Contacted",
  profile: "Profile",
  forms: "Forms",
  submitted: "Submitted",
  payment_pending: "Payment pending",
  locked: "Locked",
  won: "Won",
  lost: "Lost",
};

export const NEXT_STAGES: Record<CRMStage, CRMStage[]> = {
  new: ["contacted", "lost"],
  contacted: ["profile", "lost"],
  profile: ["forms", "lost"],
  forms: ["submitted", "lost"],
  submitted: ["payment_pending", "lost"],
  payment_pending: ["locked", "lost"],
  locked: ["won", "lost"],
  won: [],
  lost: [],
};

export function phaseOf(stage: CRMStage): PhaseKey {
  return PHASES.find((p) => p.stages.includes(stage))?.key ?? "new";
}

export function phaseLabel(stage: CRMStage): string {
  const key = phaseOf(stage);
  if (key === "done") return STAGE_LABEL[stage];
  return PHASES.find((p) => p.key === key)?.label ?? STAGE_LABEL[stage];
}

export function isOpen(stage: CRMStage): boolean {
  return stage !== "won" && stage !== "lost";
}

export function nextStage(stage: CRMStage): CRMStage | undefined {
  return NEXT_STAGES[stage].find((s) => s !== "lost");
}

const DAY = new Intl.DateTimeFormat("en-IN", { weekday: "short", day: "numeric", month: "short" });

export function formatDay(iso?: string): string {
  if (!iso) return "";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "";
  return DAY.format(d);
}

function startOfDay(d: Date): number {
  return new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime();
}

export function daysUntil(iso: string): number {
  return Math.round((startOfDay(new Date(iso)) - startOfDay(new Date())) / 86_400_000);
}

export type DueInfo = { text: string; tone: "danger" | "warning" | "neutral" };

export function dueInfo(student: Pick<CRMStudent, "next_follow_up_at" | "stage">): DueInfo {
  if (!isOpen(student.stage)) return { text: "Closed", tone: "neutral" };
  if (!student.next_follow_up_at) return { text: "No follow-up set", tone: "neutral" };
  const days = daysUntil(student.next_follow_up_at);
  if (days < 0) {
    const n = Math.abs(days);
    return { text: `Overdue by ${n} ${n === 1 ? "day" : "days"}`, tone: "danger" };
  }
  if (days === 0) return { text: "Due today", tone: "warning" };
  if (days === 1) return { text: "Due tomorrow", tone: "neutral" };
  return { text: `Due ${formatDay(student.next_follow_up_at)}`, tone: "neutral" };
}

export function relativeTime(iso?: string): string {
  if (!iso) return "";
  const then = new Date(iso).getTime();
  if (Number.isNaN(then)) return "";
  const mins = Math.max(0, Math.round((Date.now() - then) / 60_000));
  if (mins < 1) return "just now";
  if (mins < 60) return `${mins}m ago`;
  const hours = Math.round(mins / 60);
  if (hours < 24) return `${hours}h ago`;
  const days = Math.round(hours / 24);
  if (days < 30) return `${days}d ago`;
  return formatDay(iso);
}

export type TodayGroup = { key: string; title: string; hint: string; students: CRMStudent[] };

/** Exclusive Today groups: overdue, due today, waiting on payment, new, no follow-up, upcoming. */
export function todayGroups(students: CRMStudent[]): TodayGroup[] {
  const open = students.filter((s) => isOpen(s.stage));
  const taken = new Set<string>();
  const take = (pred: (s: CRMStudent) => boolean) => {
    const out = open.filter((s) => !taken.has(s.id) && pred(s));
    out.forEach((s) => taken.add(s.id));
    return out;
  };
  const overdue = take((s) => s.bucket === "overdue");
  const today = take((s) => s.bucket === "today");
  const waiting = take((s) => s.stage === "payment_pending");
  const fresh = take((s) => s.stage === "new");
  const none = take((s) => !s.next_follow_up_at);
  const upcoming = take(() => true);
  return [
    { key: "overdue", title: "Overdue", hint: "Follow-up date has passed.", students: overdue },
    { key: "today", title: "Due today", hint: "Call or message them today.", students: today },
    { key: "payment", title: "Waiting on payment", hint: "Application is submitted and the payment handover is next.", students: waiting },
    { key: "new", title: "New since your last move", hint: "Fresh guidance requests to contact.", students: fresh },
    { key: "none", title: "No follow-up set", hint: "Pick the ones you want to call and set a date.", students: none },
    { key: "upcoming", title: "Coming up", hint: "Planned follow-ups in the next days.", students: upcoming },
  ].filter((g) => g.students.length > 0);
}

const DUE_RANK: Record<CRMStudent["bucket"], number> = { overdue: 0, today: 1, upcoming: 2, none: 3 };

export function sortForList(students: CRMStudent[]): CRMStudent[] {
  return [...students].sort((a, b) => {
    const aOpen = isOpen(a.stage);
    const bOpen = isOpen(b.stage);
    if (aOpen !== bOpen) return aOpen ? -1 : 1;
    const rank = DUE_RANK[a.bucket] - DUE_RANK[b.bucket];
    if (rank !== 0) return rank;
    if (a.next_follow_up_at && b.next_follow_up_at) {
      return new Date(a.next_follow_up_at).getTime() - new Date(b.next_follow_up_at).getTime();
    }
    return a.student_name.localeCompare(b.student_name);
  });
}

export function quickFollowUp(label: string, days: number, at: Date = new Date()): { label: string; iso: string } {
  const d = new Date(at.getFullYear(), at.getMonth(), at.getDate() + days, 10, 0, 0);
  return { label, iso: d.toISOString() };
}
