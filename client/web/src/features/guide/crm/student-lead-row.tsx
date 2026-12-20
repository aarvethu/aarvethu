import { motion } from "framer-motion";
import { StudentBadge } from "@/components/ui/student-feedback";
import type { CRMStudent } from "../hooks";

export function StudentLeadRow({
  student,
  dragging = false,
  onOpen,
  onDragStart,
  onDragEnd,
}: {
  student: CRMStudent;
  dragging?: boolean;
  onOpen: () => void;
  onDragStart?: () => void;
  onDragEnd?: () => void;
}) {
  // `layout` is what gives the board its live sibling displacement: when the
  // preview group moves this card between columns, every other card springs to
  // its new slot (user-directed 2026-12-14). The dragged card lifts and dims in
  // place; the floating copy is the browser's own drag image.
  return (
    <motion.button
      layout
      layoutId={student.id}
      draggable
      onDragStart={(event) => {
        const transfer = (event as unknown as DragEvent).dataTransfer;
        transfer?.setData("text/crm-id", student.id);
        if (transfer) transfer.effectAllowed = "move";
        onDragStart?.();
      }}
      onDragEnd={onDragEnd}
      onClick={onOpen}
      animate={{ opacity: dragging ? 0.45 : 1, scale: dragging ? 0.99 : 1 }}
      transition={{ type: "spring", stiffness: 420, damping: 34 }}
      className="w-full rounded-2xl bg-lumina-card p-4 text-left shadow-sm focus-visible:ring-2 focus-visible:ring-lumina-primary"
      aria-label={`${student.student_name}, ${dragging ? "dragging" : student.stage.replaceAll("_", " ")}`}
    >
      <p className="font-semibold">{student.student_name}</p>
      <p className="mt-1 truncate text-[11px] text-lumina-muted-foreground">
        {student.student_email}
      </p>
      <div className="mt-[var(--aur-s-3)] flex items-center justify-between">
        <StudentBadge variant={student.access_granted ? "success" : "warning"}>
          {student.access_granted ? "Profile access" : "Masked access"}
        </StudentBadge>
        <span className="text-[10px]">{student.notes_count} notes</span>
      </div>
    </motion.button>
  );
}
