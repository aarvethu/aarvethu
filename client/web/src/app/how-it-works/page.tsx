'use client';
// /how-it-works — the standalone, shareable version of the six-step journey that
// until now existed only as a band on the home page and a grid on /about.
//
// The step content is the same six stages the product actually implements
// (discover → compare → verify → apply → track → enrol), so the page cannot
// drift into describing a flow that does not exist. The band's copy on `/` and
// the grid on `/about` are unchanged: this route exists so the journey has an
// indexable URL to link, share and print, which neither of those surfaces can
// offer.

import { useRouter } from 'next/navigation';
import { I } from "@/components/ui/icons";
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
import hiwArt from "@/assets/illustrations/how-it-works.jpg";

type FeatureItem = EdFeature;
const STEPS: { step: number; icon: React.ReactNode; title: string; description: string }[] = [
  {
    step: 1,
    icon: <I.Search size={20} />,
    title: "Discover",
    description: "Search colleges by course, city or state. Sponsored placements are labelled.",
  },
  {
    step: 2,
    icon: <I.Columns size={20} />,
    title: "Compare",
    description: "Compare up to five colleges by fees, seats, placements and AARVETHU Score.",
  },
  {
    step: 3,
    icon: <I.ShieldCheck size={20} />,
    title: "Verify",
    description: "Read the seat verification status: live, recently verified or information only.",
  },
  {
    step: 4,
    icon: <I.Clipboard size={20} />,
    title: "Apply",
    description: "Apply with saved details, document uploads and autosave.",
  },
  {
    step: 5,
    icon: <I.File size={20} />,
    title: "Track",
    description: "Follow review, corrections and decisions on the application timeline.",
  },
  {
    step: 6,
    icon: <I.BadgeCheck size={20} />,
    title: "Enrol",
    description:
      "Review and accept an offer. Fee receipts are itemised; payments in this build are sandbox transactions.",
  },
];

const FOR_STUDENTS: FeatureItem[] = [
  {
    icon: <I.Heart size={20} />,
    title: "Save without a commitment",
    description:
      "Saving and comparing colleges are free; your shortlist requires a student account.",
  },
  {
    icon: <I.Lock size={20} />,
    title: "Your contact details stay private",
    description:
      "A college sees a masked mobile number and a college-scoped student code, never your account identity.",
  },
  {
    icon: <I.Wallet size={20} />,
    title: "Know the fee before you pay",
    description:
      "Each college lists its own application and admission fee. The admission fee is credited to that college in full.",
  },
  {
    icon: <I.Chat size={20} />,
    title: "Ask a Guide",
    description:
      "Stuck on a choice? Ask a registered Guide a question. Every account starts with free credits.",
  },
];

const FOR_COLLEGES: FeatureItem[] = [
  {
    icon: <I.Building size={20} />,
    title: "Publish a verified profile",
    description:
      "Courses, fees, seats, hostel, food and placements, all maintained by your admissions desk in one console.",
  },
  {
    icon: <I.Layers size={20} />,
    title: "Own your admissions pipeline",
    description:
      "Review applications, request corrections and shortlist candidates without waiting on an account manager.",
  },
  {
    icon: <I.Calendar size={20} />,
    title: "Publish your review timeline",
    description:
      "Your service level is shown on your public profile, so applicants know how long a review takes before they apply.",
  },
  {
    icon: <I.TrendingUp size={20} />,
    title: "Track growth transparently",
    description:
      "Confirmed admissions and profile completion against admin-defined levels with published benefits.",
  },
];

export default function HowItWorksPage() {
  const router = useRouter();

  const responses = [
    "College-published courses, location and fee details.",
    "Fees, seats, placements and score in a side-by-side view.",
    "Live, recently verified or information-only seat labels.",
    "A guided flow with saved details and document uploads.",
    "A visible record of review, corrections and decisions.",
    "An offer and an itemised fee receipt in the same flow.",
  ];
  return (
    <EdPage>
      <div className="public-content">
        <EdHeading
          label="The admissions journey"
          title="How AARVETHU works."
          lead="Six connected stages, from exploring colleges to accepting an offer. Move at your pace; review the details before each commitment."
        >
          <EdButton onClick={() => router.push("/search")}>
            Explore colleges <I.ArrowR size={16} />
          </EdButton>
        </EdHeading>
        <nav aria-label="Admissions stages" className="border-b border-ed-line bg-ed-paper">
          <EdContainer className="flex flex-wrap gap-x-8 gap-y-4 py-5">
            {STEPS.map((s) => (
              <a
                key={s.step}
                href={`#stage-${s.step}`}
                className="inline-flex items-center gap-2 text-sm font-semibold text-ed-blue hover:underline"
              >
                <span className="text-xs text-ed-soft">0{s.step}</span>
                {s.title}
                <I.ArrowR size={13} />
              </a>
            ))}
          </EdContainer>
        </nav>
        <EdContainer>
          <div className="grid items-center gap-8 border-b border-ed-line py-8 md:grid-cols-[1fr_1.2fr]">
            <div>
              <p className="text-xs font-semibold uppercase text-ed-blue">Before you commit</p>
              <h2 className="mt-4 font-display text-3xl font-bold">Start with the facts.</h2>
              <p className="mt-4 max-w-md text-sm leading-relaxed text-ed-body">
                Review course requirements, fees and seat verification. College-published
                information is a starting point, not an admission guarantee.
              </p>
            </div>
            <img
              src={hiwArt.src}
              alt="A student following the path towards a college"
              width={1200}
              height={1000}
              loading="lazy"
              className="aspect-[2/1] w-full object-cover"
            />
          </div>
          {STEPS.map((step, i) => (
            <section
              key={step.step}
              id={`stage-${step.step}`}
              className="grid scroll-mt-28 gap-6 border-b border-ed-line py-10 md:grid-cols-[100px_0.8fr_1.2fr] md:gap-10"
            >
              <div className="flex items-center gap-5 md:flex-col md:items-start">
                <span className="font-display text-4xl font-bold text-ed-blue">0{step.step}</span>
                {step.icon}
              </div>
              <div>
                <h2 className="font-display text-3xl font-bold">{step.title}</h2>
                <p className="mt-3 text-sm leading-relaxed text-ed-body">{step.description}</p>
              </div>
              <dl>
                <div className="border-b border-ed-line pb-4">
                  <dt className="text-xs font-semibold uppercase text-ed-soft">Your next step</dt>
                  <dd className="mt-2 text-sm text-ed-ink">
                    {
                      [
                        "Choose the course and location you are considering.",
                        "Build a shortlist and weigh the differences.",
                        "Read the verification label beside the seat figure.",
                        "Review your details and submit the required documents.",
                        "Respond to corrections and review the college’s decision.",
                        "Review the offer and fee breakdown before accepting.",
                      ][i]
                    }
                  </dd>
                </div>
                <div className="pt-4">
                  <dt className="text-xs font-semibold uppercase text-ed-soft">On AARVETHU</dt>
                  <dd className="mt-2 text-sm leading-relaxed text-ed-body">{responses[i]}</dd>
                </div>
              </dl>
            </section>
          ))}
        </EdContainer>
        <EdSection>
          <div className="grid gap-10 lg:grid-cols-2">
            <div>
              <h2 className="mb-6 font-display text-2xl font-bold">For students</h2>
              <EdDefinitions items={FOR_STUDENTS} />
            </div>
            <div>
              <h2 className="mb-6 font-display text-2xl font-bold">For colleges</h2>
              <EdDefinitions items={FOR_COLLEGES} />
            </div>
          </div>
        </EdSection>
        <EdClosing
          title="Questions before you apply?"
          lead="Find answers about verification, fees, accounts and applications."
          action="Read the FAQs"
          onAction={() => router.push("/faqs")}
        />
      </div>
    </EdPage>
  );
}
