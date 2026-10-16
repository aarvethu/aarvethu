'use client';
// Content-led public About page; live counts and existing destinations are preserved.

import { useState } from "react";
import { useRouter } from 'next/navigation';
import { I } from "@/components/ui/icons";
import { usePlatformStats } from "@/hooks/use-platform-stats";
import {
  EdPage,
  EdHeading,
  EdSection,
  EdContainer,
  EdButton,
  EdDefinitions,
  EdClosing,
  type EdFeature,
} from "@/components/editorial/kit";
import aboutArt from "@/assets/illustrations/about.jpg";

type FeatureItem = EdFeature;
type TrustProof = { icon: React.ReactNode; title: string; description: string };

const STUDENT_FEATURES: FeatureItem[] = [
  {
    icon: <I.Search size={20} />,
    title: "College discovery",
    description: "Search institutions by course, city or state.",
  },
  {
    icon: <I.Columns size={20} />,
    title: "Side-by-side comparison",
    description: "Compare up to five colleges by fees, seats and placements.",
  },
  {
    icon: <I.Clipboard size={20} />,
    title: "Guided application",
    description: "Reuse your details in a guided application with autosave.",
  },
  {
    icon: <I.File size={20} />,
    title: "Status tracking",
    description: "Follow review, correction and decision on an application timeline.",
  },
  {
    icon: <I.Card size={20} />,
    title: "Sandbox payments",
    description:
      "Review fee breakdowns and receipts. Payments in this build are sandbox transactions.",
  },
  {
    icon: <I.Chat size={20} />,
    title: "Assistant support",
    description: "Ask the AARVETHU Assistant whenever a step is unclear.",
  },
];

const COLLEGE_FEATURES: FeatureItem[] = [
  {
    icon: <I.Settings size={20} />,
    title: "Self-service onboarding",
    description: "Register your institution and complete its profile for verification.",
  },
  {
    icon: <I.Layers size={20} />,
    title: "Catalog management",
    description: "Maintain courses, fees, seats and placement records in one dashboard.",
  },
  {
    icon: <I.Clipboard size={20} />,
    title: "Application review",
    description:
      "Review applications, request corrections and shortlist candidates inside the console.",
  },
  {
    icon: <I.Chat size={20} />,
    title: "Student queries",
    description: "Answer questions through the platform without exposing personal contact details.",
  },
  {
    icon: <I.BadgeCheck size={20} />,
    title: "Completion tracking",
    description: "See the profile fields required for public visibility.",
  },
  {
    icon: <I.TrendingUp size={20} />,
    title: "Growth engine",
    description:
      "Track confirmed admissions and profile completion against transparent, admin-defined levels.",
  },
];

const HOW_FEATURES: FeatureItem[] = [
  {
    icon: <I.Search size={20} />,
    title: "Discover",
    description: "Browse a catalog of verified colleges with transparent seat and fee data.",
  },
  {
    icon: <I.Columns size={20} />,
    title: "Compare",
    description: "Weigh institutions against each other before you commit.",
  },
  {
    icon: <I.ShieldCheck size={20} />,
    title: "Verify",
    description:
      "Every seat figure carries its verification status, never presented as certainty it does not have.",
  },
  {
    icon: <I.Clipboard size={20} />,
    title: "Apply",
    description: "Submit one guided application with document uploads and autosave.",
  },
  {
    icon: <I.File size={20} />,
    title: "Track",
    description: "Watch every step from under review to a final decision.",
  },
  {
    icon: <I.BadgeCheck size={20} />,
    title: "Enrol",
    description: "Confirm your seat with the fee handled inside the same flow.",
  },
];

const TRUST_PROOFS: TrustProof[] = [
  {
    icon: <I.Tag size={18} />,
    title: "Sponsored placements are labelled",
    description:
      "Paid placements are marked “Sponsored” and may appear first. Sponsorship does not affect the AARVETHU Score.",
  },
  {
    icon: <I.Scale size={18} />,
    title: "The AARVETHU Score is never sold",
    description:
      "The score uses published factors. Colleges cannot buy a higher score or remove deductions.",
  },
  {
    icon: <I.CheckCircle size={18} />,
    title: "Verification is explicit",
    description: "Seat figures carry a live, recently verified or information-only label.",
  },
  {
    icon: <I.Lock size={18} />,
    title: "Student contact stays private",
    description:
      "Colleges see masked contact details and a college-scoped student code, not your account identity.",
  },
];

export default function AboutPage() {
  const router = useRouter();
  const [audience, setAudience] = useState<"students" | "colleges">("students");
  const { data: stats } = usePlatformStats();
  const fmt = (n?: number) => (typeof n === "number" ? n.toLocaleString("en-IN") : "—");

  const items = audience === "students" ? STUDENT_FEATURES : COLLEGE_FEATURES;
  return (
    <EdPage>
      <div className="public-content">
        <EdHeading
          label="About the platform"
          title="AARVETHU. Admissions, connected."
          lead="College discovery, applications and admissions management in one place. Clear information for students. A connected workflow for colleges."
        >
          <div className="flex flex-wrap gap-3">
            <EdButton onClick={() => router.push("/search")}>
              Explore colleges <I.ArrowR size={16} />
            </EdButton>
            <EdButton variant="ghost" onClick={() => router.push("/how-it-works")}>
              The admissions journey <I.ArrowR size={16} />
            </EdButton>
          </div>
        </EdHeading>
        <EdContainer>
          <div className="grid border-b border-ed-line md:grid-cols-[1fr_1.2fr]">
            <div className="flex flex-col justify-center py-8 md:pr-12">
              <p className="text-xs font-semibold uppercase text-ed-blue">
                From information to a decision
              </p>
              <h2 className="mt-4 font-display text-3xl font-bold leading-tight">
                A clearer view of your next step.
              </h2>
              <p className="mt-4 max-w-md text-sm leading-relaxed text-ed-body">
                Compare college-published courses, fees and seats. Keep your shortlist and
                applications connected as you move forward.
              </p>
            </div>
            <img
              src={aboutArt.src}
              alt="Students reviewing their college options together on campus"
              width={1200}
              height={1000}
              loading="lazy"
              className="aspect-[2/1] w-full object-cover"
            />
          </div>
        </EdContainer>
        {stats && (
          <EdContainer>
            <dl className="grid grid-cols-3 border-b border-ed-line">
              {[
                { v: fmt(stats.verified_colleges), l: "Verified colleges" },
                { v: fmt(stats.students), l: "Students reached" },
                { v: fmt(stats.applications), l: "Applications tracked" },
              ].map((item) => (
                <div key={item.l} className="py-6">
                  <dt className="font-display text-2xl font-bold md:text-4xl">{item.v}</dt>
                  <dd className="mt-2 text-xs text-ed-body sm:text-sm">{item.l}</dd>
                </div>
              ))}
            </dl>
          </EdContainer>
        )}
        <EdSection>
          <div className="grid gap-10 lg:grid-cols-[0.65fr_1.35fr] lg:gap-20">
            <div>
              <p className="text-xs font-semibold uppercase text-ed-blue">
                Two sides. One platform.
              </p>
              <h2 className="mt-4 font-display text-3xl font-bold leading-tight">
                {audience === "students" ? "Your college journey." : "Your admissions desk."}
              </h2>
              <div className="mt-6 flex flex-wrap gap-2">
                {(["students", "colleges"] as const).map((a) => (
                  <EdButton
                    key={a}
                    variant="secondary"
                    pressed={audience === a}
                    onClick={() => setAudience(a)}
                    className={audience === a ? "border-ed-blue bg-ed-sky text-ed-blue" : ""}
                  >
                    For {a}
                  </EdButton>
                ))}
              </div>
              <p className="mt-5 text-sm leading-relaxed text-ed-body">
                {audience === "students"
                  ? "Make a shortlist, review the facts and follow each application."
                  : "Publish your profile and keep your admissions work in one console."}
              </p>
            </div>
            <ol>
              {items.map((item, i) => (
                <li
                  key={item.title}
                  className="grid grid-cols-[36px_1fr] gap-4 border-t border-ed-line py-5 sm:grid-cols-[36px_0.7fr_1.3fr]"
                >
                  <span className="pt-1 text-xs font-semibold text-ed-soft">
                    {String(i + 1).padStart(2, "0")}
                  </span>
                  <h3 className="font-display text-lg font-semibold">{item.title}</h3>
                  <p className="text-sm leading-relaxed text-ed-body">{item.description}</p>
                </li>
              ))}
            </ol>
          </div>
        </EdSection>
        <section className="border-y border-ed-line bg-ed-butter/30 py-8">
          <EdContainer>
            <div className="flex flex-wrap items-center justify-between gap-4">
              {HOW_FEATURES.map((item, i) => (
                <div key={item.title} className="flex items-center gap-3">
                  <span className="text-xs text-ed-soft">0{i + 1}</span>
                  <span className="font-display text-lg font-semibold">{item.title}</span>
                  {i < 5 && <I.ArrowR size={14} className="text-ed-soft" />}
                </div>
              ))}
            </div>
          </EdContainer>
        </section>
        <EdSection>
          <div className="grid gap-10 lg:grid-cols-[0.65fr_1.35fr] lg:gap-20">
            <div>
              <p className="text-xs font-semibold uppercase text-ed-blue">
                Transparency in practice
              </p>
              <h2 className="mt-4 font-display text-3xl font-bold">Know what you’re looking at.</h2>
              <p className="mt-4 text-sm leading-relaxed text-ed-body">
                Visibility, verification and privacy are different things. Here is how they are
                presented.
              </p>
            </div>
            <EdDefinitions items={TRUST_PROOFS} />
          </div>
        </EdSection>
        <EdClosing
          title="Find your next college."
          lead="Review courses, fees and admissions information before you apply."
          action="Explore colleges"
          onAction={() => router.push("/search")}
        />
      </div>
    </EdPage>
  );
}
