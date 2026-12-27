"use client";
import { Suspense, type ComponentType } from "react";
import { Bot, Briefcase, CalendarDays, ClipboardList, FileText, GraduationCap, Home, IdCard, Landmark, LifeBuoy, MessageSquareWarning, Receipt, School, ScrollText, ShieldCheck, UserRound, Users } from "lucide-react";
import { Shell, type NavGroup } from "@/kit/shell";
import { Empty, Go, Page } from "@/kit/ui";
import { Button } from "@/components/ui/button";
import { useDb, useSession } from "@/services";
import { StudentApplications, StudentGuidance, StudentHome, StudentId, StudentKyc, StudentPassport, StudentProfile, StudentRefunds } from "@/screens/student1";
import { StudentCampus, StudentCareer, StudentDates, StudentGrievances, StudentGuidelines, StudentLearning, StudentNila, StudentSchemes, StudentSupport } from "@/screens/student2";

const SECTIONS: Record<string, ComponentType> = {
  home: StudentHome,
  applications: StudentApplications,
  refunds: StudentRefunds,
  guidance: StudentGuidance,
  profile: StudentProfile,
  kyc: StudentKyc,
  passport: StudentPassport,
  "student-id": StudentId,
  "my-campus": StudentCampus,
  grievances: StudentGrievances,
  support: StudentSupport,
  nila: StudentNila,
  dates: StudentDates,
  schemes: StudentSchemes,
  guidelines: StudentGuidelines,
  career: StudentCareer,
  learning: StudentLearning,
};

export function StudentPortal({ section }: { section: string }) {
  const db = useDb();
  const s = useSession();
  const S = SECTIONS[section];
  const apps = db.applications.filter((a) => a.studentId === s.studentId);
  const groups: NavGroup[] = [
    {
      items: [
        { id: "home", label: "Home", icon: Home },
        { id: "applications", label: "Applications", icon: ClipboardList, count: apps.filter((a) => ["offered", "correction_required", "submitted"].includes(a.status)).length },
        { id: "guidance", label: "Guidance", icon: Users },
        { id: "my-campus", label: "My Campus", icon: School },
      ],
    },
    {
      label: "About me",
      items: [
        { id: "passport", label: "Passport", icon: ScrollText },
        { id: "profile", label: "Profile", icon: UserRound },
        { id: "kyc", label: "Documents", icon: ShieldCheck },
        { id: "student-id", label: "Student ID", icon: IdCard },
      ],
    },
    {
      label: "Help",
      items: [
        { id: "nila", label: "Ask NILA", icon: Bot },
        { id: "support", label: "Support", icon: LifeBuoy },
        { id: "refunds", label: "Refunds", icon: Receipt },
        { id: "grievances", label: "Complaints", icon: MessageSquareWarning },
      ],
    },
    {
      label: "Plan ahead",
      items: [
        { id: "dates", label: "Important dates", icon: CalendarDays },
        { id: "schemes", label: "Government schemes", icon: Landmark },
        { id: "guidelines", label: "Guidelines", icon: FileText },
        ...(db.flags.career_hub ? [{ id: "career", label: "Career Hub", icon: Briefcase }] : []),
        ...(db.flags.learning_hub ? [{ id: "learning", label: "Learning Hub", icon: GraduationCap }] : []),
      ],
    },
  ];
  return (
    <Suspense fallback={null}>
      <Shell surface="student" base="/student" section={section} groups={groups} need={["student"]} roleLabel="Student" bottom={["home", "applications", "guidance", "my-campus"]}>
        {S ? <S key={section} /> : <Page title="Not found"><Empty title="This page doesn't exist" action={<Button asChild><Go href="/student/home">Back to home</Go></Button>} /></Page>}
      </Shell>
    </Suspense>
  );
}
