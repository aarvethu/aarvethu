import { StudentBadge } from "@/components/ui/student-feedback";
import type { CRMStudent } from "../hooks";
export function StudentLeadRow({
  student,
  onOpen,
}: {
  student: CRMStudent;
  onOpen: () => void;
}) {
  return (
    <button
      draggable
      onDragStart={(e) => e.dataTransfer.setData("text/crm-id", student.id)}
      onClick={onOpen}
      className="w-full rounded-2xl bg-lumina-card p-4 text-left shadow-sm focus-visible:ring-2 focus-visible:ring-lumina-primary"
    >
      <p className="font-semibold">{student.student_name}</p>
      <p className="mt-1 truncate text-[11px] text-lumina-muted-foreground">
        {student.student_email}
      </p>
      <div className="mt-3 flex items-center justify-between">
        <StudentBadge variant={student.access_granted ? "success" : "warning"}>
          {student.access_granted ? "Profile access" : "Masked access"}
        </StudentBadge>
        <span className="text-[10px]">{student.notes_count} notes</span>
      </div>
    </button>
  );
}
