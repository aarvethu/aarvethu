"use client";
import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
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
import { useToast } from "@/lib/toast-context";
import { useCreateGuideMapping, useGuideMappings } from "../hooks";

type CollegeOption = { id: string; name: string; city: string; state: string };

export function MyCollegesTab() {
  const mappings = useGuideMappings();
  const create = useCreateGuideMapping();
  const { notify } = useToast();
  const [collegeID, setCollegeID] = useState("");
  const [department, setDepartment] = useState("");
  const [kind, setKind] = useState<"declared" | "college_authorised">("declared");

  const { data: colleges } = useQuery<{ colleges: CollegeOption[] }>({
    queryKey: ["colleges", "guide-mappings"],
    queryFn: () => api("/colleges?limit=100"),
  });

  const submit = () => {
    create.mutate(
      { college_id: collegeID, department: department.trim(), kind },
      {
        onSuccess: () => {
          notify(
            kind === "college_authorised"
              ? "Authorisation request sent to the college."
              : "College added to your list.",
          );
          setCollegeID("");
          setDepartment("");
        },
        onError: (e) => notify(e.message),
      },
    );
  };

  if (mappings.isLoading)
    return <StudentSkeleton className="h-72 w-full rounded-[32px]" />;

  return (
    <div className="space-y-6">
      {(mappings.error || create.error) && (
        <StudentInlineError>
          {mappings.error?.message || create.error?.message}
        </StudentInlineError>
      )}

      <StudentCard>
        <StudentCardHeader>
          <StudentCardTitle>Add a college</StudentCardTitle>
          <p className="mt-1 text-sm text-lumina-muted-foreground">
            Declared colleges are self-attested and active immediately. A
            college-authorised entry sends an approval request to the college.
          </p>
        </StudentCardHeader>
        <StudentCardContent>
          <div className="grid gap-4 md:grid-cols-3">
            <label className="text-sm font-medium">
              College
              <select
                className="mt-1 w-full rounded-xl border border-lumina-border bg-white p-3"
                value={collegeID}
                onChange={(e) => setCollegeID(e.target.value)}
              >
                <option value="">Select a college</option>
                {(colleges?.colleges || []).map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name} — {c.city}
                  </option>
                ))}
              </select>
            </label>
            <label className="text-sm font-medium">
              Department (optional)
              <input
                className="mt-1 w-full rounded-xl border border-lumina-border p-3"
                value={department}
                onChange={(e) => setDepartment(e.target.value)}
                placeholder="Computer Science"
              />
            </label>
            <label className="text-sm font-medium">
              Relationship
              <select
                className="mt-1 w-full rounded-xl border border-lumina-border bg-white p-3"
                value={kind}
                onChange={(e) =>
                  setKind(e.target.value as "declared" | "college_authorised")
                }
              >
                <option value="declared">Self-declared</option>
                <option value="college_authorised">College authorised (needs approval)</option>
              </select>
            </label>
          </div>
          <div className="mt-4">
            <Btn onClick={submit} disabled={!collegeID || create.isPending}>
              {create.isPending ? "Saving…" : "Add college"}
            </Btn>
          </div>
        </StudentCardContent>
      </StudentCard>

      <section>
        <h2 className="mb-3 text-sm font-bold uppercase tracking-wide">My colleges</h2>
        {!mappings.data?.mappings.length ? (
          <EmptyState
            title="No colleges mapped"
            description="Add the colleges you actually guide students for."
            icon={<I.MapPin size={28} />}
          />
        ) : (
          <div className="grid gap-4 lg:grid-cols-2">
            {mappings.data.mappings.map((m) => (
              <StudentCard key={m.id}>
                <StudentCardHeader>
                  <div className="flex items-start justify-between gap-3">
                    <StudentCardTitle>{m.college_name}</StudentCardTitle>
                    <div className="flex gap-2">
                      {m.kind === "college_authorised" ? (
                        <StudentBadge
                          variant={
                            m.status === "approved"
                              ? "success"
                              : m.status === "rejected"
                                ? "danger"
                                : "warning"
                          }
                        >
                          {m.status === "approved"
                            ? "Authorised"
                            : m.status === "rejected"
                              ? "Rejected"
                              : "Awaiting college approval"}
                        </StudentBadge>
                      ) : (
                        <StudentBadge variant="info">Self-declared</StudentBadge>
                      )}
                    </div>
                  </div>
                  <p className="mt-1 text-sm text-lumina-muted-foreground">
                    {m.department || "All departments"}
                  </p>
                </StudentCardHeader>
                {m.note && (
                  <StudentCardContent>
                    <p className="rounded-xl border border-lumina-border bg-lumina-muted/40 p-3 text-sm">
                      College note: {m.note}
                    </p>
                  </StudentCardContent>
                )}
              </StudentCard>
            ))}
          </div>
        )}
      </section>
    </div>
  );
}
