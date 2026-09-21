"use client";
import { useParams, useRouter } from "next/navigation";
import { Btn } from "@/components/ui";
import { StudentCard } from "@/components/ui/student-card";
import {
  StudentBadge,
  StudentSkeleton,
} from "@/components/ui/student-feedback";
import { LuminaPageShell } from "@/components/ui/student-page-shell";
import { useGuide } from "@/features/guide/hooks";
export default function GuideDetailPage() {
  const p = useParams<{ id: string }>();
  const r = useRouter();
  const q = useGuide(p.id);
  if (q.isLoading)
    return <StudentSkeleton className="m-6 h-64 rounded-[32px]" />;
  const g = q.data?.guide;
  return (
    <LuminaPageShell>
      {g && (
        <StudentCard className="p-6">
          <StudentBadge variant={g.verified ? "success" : "info"}>
            {g.verified ? "Verified" : "Guide"}
          </StudentBadge>
          <h1 className="mt-3 text-2xl font-semibold">{g.display_name}</h1>
          <p className="mt-2 text-lumina-muted-foreground">{g.headline}</p>
          <p className="mt-5 text-sm">
            {g.specialties.join(" · ")} · {g.experience_years} years experience
          </p>
          <Btn
            className="mt-6"
            onClick={() => r.push(`/guides?guide=${g.user_id}`)}
          >
            Request guidance
          </Btn>
        </StudentCard>
      )}
    </LuminaPageShell>
  );
}
