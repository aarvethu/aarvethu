"use client";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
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
} from "@/components/ui/student-feedback";
import { api } from "@/lib/api-client";

type Mapping = {
  id: string;
  guide_name: string;
  guide_code?: string;
  department: string;
  kind: "declared" | "college_authorised";
  status: "pending" | "approved" | "rejected";
  note?: string;
  created_at: string;
};

export function GuideRequestsTab({ notify }: { notify: (m: string) => void }) {
  const qc = useQueryClient();
  const list = useQuery<{ mappings: Mapping[] }>({
    queryKey: ["college-guide-mappings"],
    queryFn: () => api("/college/guide-mappings"),
  });
  const decide = useMutation({
    mutationFn: (vars: { id: string; decision: "approve" | "reject" }) =>
      api(`/college/guide-mappings/${vars.id}/verdict`, {
        method: "POST",
        body: JSON.stringify({ decision: vars.decision }),
      }),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["college-guide-mappings"] });
      notify("Decision saved.");
    },
    onError: (e: Error) => notify(e.message),
  });

  if (list.isLoading) return <StudentSkeleton className="h-64 w-full rounded-[32px]" />;
  if (list.error) return <StudentInlineError>{list.error.message}</StudentInlineError>;

  const rows = list.data?.mappings || [];
  const pending = rows.filter((m) => m.status === "pending");

  return (
    <div className="space-y-6">
      <section>
        <h2 className="mb-3 text-sm font-bold uppercase tracking-wide">
          Awaiting your approval
        </h2>
        {!pending.length ? (
          <EmptyState
            title="Nothing pending"
            description="Guides who ask to be listed as college-authorised appear here."
            icon={<I.Shield size={28} />}
          />
        ) : (
          <div className="grid gap-4 lg:grid-cols-2">
            {pending.map((m) => (
              <StudentCard key={m.id}>
                <StudentCardHeader>
                  <StudentCardTitle>{m.guide_name || "Student Guide"}</StudentCardTitle>
                  <p className="mt-1 text-sm text-lumina-muted-foreground">
                    {m.guide_code ? `${m.guide_code} · ` : ""}
                    {m.department || "All departments"}
                  </p>
                </StudentCardHeader>
                <StudentCardContent>
                  <div className="flex gap-2">
                    <Btn
                      onClick={() => decide.mutate({ id: m.id, decision: "approve" })}
                      disabled={decide.isPending}
                    >
                      Approve
                    </Btn>
                    <Btn
                      variant="outline"
                      onClick={() => decide.mutate({ id: m.id, decision: "reject" })}
                      disabled={decide.isPending}
                    >
                      Reject
                    </Btn>
                  </div>
                </StudentCardContent>
              </StudentCard>
            ))}
          </div>
        )}
      </section>

      <section>
        <h2 className="mb-3 text-sm font-bold uppercase tracking-wide">All requests</h2>
        <div className="overflow-hidden rounded-2xl border border-lumina-border bg-white">
          <table className="w-full text-left text-sm">
            <thead className="bg-lumina-muted/50 text-[11px] uppercase tracking-wide text-lumina-muted-foreground">
              <tr>
                <th className="px-4 py-3">Guide</th>
                <th className="px-4 py-3">Department</th>
                <th className="px-4 py-3">Status</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((m) => (
                <tr key={m.id} className="border-t border-lumina-border">
                  <td className="px-4 py-3 font-medium">{m.guide_name}</td>
                  <td className="px-4 py-3">{m.department || "All"}</td>
                  <td className="px-4 py-3">
                    <StudentBadge
                      variant={
                        m.status === "approved"
                          ? "success"
                          : m.status === "rejected"
                            ? "danger"
                            : "warning"
                      }
                    >
                      {m.status}
                    </StudentBadge>
                  </td>
                </tr>
              ))}
              {!rows.length && (
                <tr>
                  <td className="px-4 py-6 text-lumina-muted-foreground" colSpan={3}>
                    No guide requests yet.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}
