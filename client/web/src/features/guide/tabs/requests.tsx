"use client";
import { Btn } from "@/components/ui";
import { EmptyState } from "@/components/ui";
import { I } from "@/components/ui/icons";
import {
  StudentCard,
  StudentCardContent,
  StudentCardHeader,
  StudentCardTitle,
} from "@/components/ui/student-card";
import {
  StudentBadge,
  StudentInlineError,
  StudentSkeleton,
  studentStatusVariant,
} from "@/components/ui/student-feedback";
import { useCompleteRequest, useCRM, useDecideRequest, useGuideRequests } from "../hooks";
export function RequestsTab() {
  const q = useGuideRequests();
  const crm = useCRM();
  const decide = useDecideRequest();
  const complete = useCompleteRequest();
  if (q.isLoading) return <StudentSkeleton className="h-72 rounded-[32px]" />;
  if (!q.data?.requests.length)
    return (
      <EmptyState
        title="No guidance requests"
        description="Student requests will arrive here."
        icon={<I.Chat size={28} />}
      />
    );
  return (
    <div className="space-y-4">
      {(q.error || crm.error || decide.error || complete.error) && (
        <StudentInlineError>
          {(q.error || crm.error || decide.error || complete.error)?.message}
        </StudentInlineError>
      )}
      {q.data.requests.map((r) => (
        <StudentCard key={r.id}>
          <StudentCardHeader>
            <div className="flex justify-between gap-3">
              <StudentCardTitle>{r.student_name}</StudentCardTitle>
              <StudentBadge variant={studentStatusVariant(r.status)}>
                {r.status}
              </StudentBadge>
            </div>
            <p className="mt-1 text-sm text-lumina-muted-foreground">
              {r.college_name || "General counselling"} · {r.fee_credits}{" "}
              credits
            </p>
          </StudentCardHeader>
          <StudentCardContent>
            {r.student_note && (
              <p className="mb-4 rounded-2xl bg-lumina-secondary p-4 text-sm">
                {r.student_note}
              </p>
            )}
            {r.status === "requested" && (
              <div className="flex gap-2">
                <Btn
                  onClick={() =>
                    decide.mutate({ id: r.id, decision: "accept" })
                  }
                >
                  Accept
                </Btn>
                <Btn
                  tone="danger"
                  variant="outline"
                  onClick={() =>
                    decide.mutate({ id: r.id, decision: "reject" })
                  }
                >
                  Reject
                </Btn>
              </div>
            )}
            {r.status === "accepted" && (() => {
              const enrollment = crm.data?.students.find((student) => student.request_id === r.id);
              const ready = enrollment && ["submitted", "payment_pending", "locked", "won"].includes(enrollment.stage);
              return (
                <Btn
                  disabled={!ready || complete.isPending}
                  onClick={() => enrollment && complete.mutate(enrollment.id)}
                >
                  {ready ? "Mark completed" : "Complete after submission"}
                </Btn>
              );
            })()}
          </StudentCardContent>
        </StudentCard>
      ))}
    </div>
  );
}
