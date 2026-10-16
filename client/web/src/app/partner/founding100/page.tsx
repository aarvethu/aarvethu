'use client';
// Campaign presentation only; the shared form retains registration, verification and redirect logic.
import { I } from "@/components/ui/icons";
import {
  EdPage,
  EdContainer,
  EdSection,
  EdButton,
  Eyebrow,
  EdDefinitions,
} from "@/components/editorial/kit";
import { PartnerRegistrationForm } from "@/components/partner-registration-form";
import { useRouter } from 'next/navigation';
import foundingArt from "@/assets/illustrations/founding100.jpg";

const STEPS = [
  {
    number: "01",
    title: "Register your institution",
    description: "Share your institution, representative and location details.",
    icon: I.Building,
    tone: "bg-ed-sky",
  },
  {
    number: "02",
    title: "Complete your profile",
    description: "Sign in with an emailed code and complete your profile for verification.",
    icon: I.ShieldCheck,
    tone: "bg-ed-mint",
  },
  {
    number: "03",
    title: "Founding placement",
    description: "Placement is confirmed as the campaign finalizes its partner list.",
    icon: I.Clipboard,
    tone: "bg-ed-butter",
  },
];

export default function Founding100Page() {
  const router = useRouter();
  const goToRegistration = () => {
    const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    document
      .getElementById("founding-registration")
      ?.scrollIntoView({ behavior: reducedMotion ? "instant" : "smooth", block: "start" });
  };

  return (
    <EdPage>
      <div className="public-content">
        <header className="relative isolate overflow-hidden border-b border-ed-line">
          <img
            src={foundingArt.src}
            alt="College representatives preparing their partnership profile beside a university with a verified shield"
            width={1536}
            height={864}
            fetchPriority="high"
            className="pointer-events-none absolute inset-0 -z-10 hidden h-full w-full object-cover object-right lg:block"
          />
          <EdContainer className="relative pt-8 lg:py-20">
            <div className="ed-rise max-w-xl lg:max-w-[48%]">
              <Eyebrow tone="orange">For college partners · limited-time program</Eyebrow>
              <h1 className="mt-6 font-display text-5xl font-extrabold leading-[1.05] tracking-normal text-ed-ink sm:text-6xl">
                Founding <span className="text-ed-blue">100+</span>
                <br />
                Partners.
              </h1>
              <p className="mt-5 max-w-lg font-display text-2xl font-semibold leading-snug">
                An early start for your college partnership.
              </p>
              <p className="mt-4 max-w-lg text-base leading-relaxed text-ed-body">
                Register your institution and prepare its public profile. Founding placement is
                confirmed separately as the campaign finalizes.
              </p>
              <div className="mt-7 flex flex-wrap gap-3">
                <EdButton onClick={goToRegistration}>
                  Join as a founding partner <I.ArrowR size={16} />
                </EdButton>
                <EdButton variant="ghost" onClick={() => router.push("/partner")}>
                  All partner options <I.ArrowR size={16} />
                </EdButton>
              </div>
              <p className="mt-5 flex items-center gap-2 text-xs font-medium text-ed-body">
                <I.ShieldCheck size={18} /> Standard college registration. No separate sign-up.
              </p>
            </div>
            <div className="-mx-4 mt-4 overflow-hidden sm:-mx-5 lg:hidden">
              <img
src={foundingArt.src}
                alt="A university and its college representatives"
                width={1536}
                height={864}
                className="h-64 w-full object-cover object-right sm:h-80"
              />
            </div>
          </EdContainer>
        </header>

        <EdSection>
          <div className="grid gap-10 lg:grid-cols-[0.7fr_1.3fr]">
            <div>
              <p className="text-xs font-semibold uppercase text-ed-blue">The program brief</p>
              <h2 className="mt-4 font-display text-3xl font-bold">
                Registration is the start.
                <br />
                Founding status is separate.
              </h2>
              <p className="mt-4 text-sm leading-relaxed text-ed-body">
                A clear distinction before you join. The campaign uses the same college registration
                flow.
              </p>
            </div>
            <EdDefinitions
              items={[
                {
                  title: "Who can register",
                  description:
                    "Institutions joining AARVETHU as college partners, with an authorised representative.",
                },
                {
                  title: "What registration creates",
                  description:
                    "A standard college-partner account. Complete your institution profile for verification.",
                },
                {
                  title: "How founding status works",
                  description:
                    "The founding partner list is confirmed as the temporary campaign finalizes. Registration is not automatic founding acceptance.",
                },
              ]}
            />
          </div>
        </EdSection>
        <EdSection eyebrow="The path to partnership" title="An early start. A clear process.">
          <div className="grid gap-8 md:grid-cols-3 md:gap-10">
            {STEPS.map(({ number, title, description, icon: Icon, tone }) => (
              <article key={number} className="border-t border-ed-line pt-6">
                <div className="flex items-center justify-between">
                  <span className={`flex h-14 w-14 items-center justify-center rounded-lg ${tone}`}>
                    <Icon size={36} />
                  </span>
                  <span className="font-display text-3xl font-semibold text-ed-body/50">
                    {number}
                  </span>
                </div>
                <h3 className="mt-5 font-display text-xl font-bold">{title}</h3>
                <p className="mt-3 text-sm leading-relaxed text-ed-body">{description}</p>
              </article>
            ))}
          </div>
        </EdSection>

        <section className="border-y border-ed-line bg-ed-butter/40 py-8">
          <EdContainer className="flex flex-col gap-4 md:flex-row md:items-start md:gap-8">
            <div className="flex shrink-0 items-center gap-3 text-ed-ink">
              <I.Info size={24} />
              <h2 className="font-display text-lg font-bold">A note on founding status</h2>
            </div>
            <p className="max-w-3xl text-sm leading-relaxed text-ed-body">
              Founding 100+ is a temporary, limited-time campaign. Registration creates a standard
              college-partner account; it does not automatically confirm founding placement. The
              founding partner list is confirmed as the campaign finalizes.
            </p>
          </EdContainer>
        </section>

        <section id="founding-registration" className="scroll-mt-24 py-16 md:py-24">
          <EdContainer className="grid items-start gap-10 lg:grid-cols-[0.8fr_1.4fr] lg:gap-16">
            <div className="lg:sticky lg:top-28">
              <Eyebrow tone="mint">College registration</Eyebrow>
              <h2 className="mt-5 font-display text-3xl font-bold leading-tight sm:text-4xl">
                Make your first
                <br className="hidden lg:block" /> move.
              </h2>
              <p className="mt-4 max-w-md leading-relaxed text-ed-body">
                Tell us about your institution and the person authorised to represent it. Your
                college partnership begins here.
              </p>
              <div className="mt-8 border-t border-ed-line pt-6">
                <h3 className="text-sm font-bold">Have these details ready</h3>
                <ul className="mt-4 space-y-4 text-sm text-ed-body">
                  {[
                    "Institution details and official email",
                    "Authorised representative details",
                    "Campus location and address",
                    "An email for your college portal login",
                  ].map((item) => (
                    <li key={item} className="flex items-start gap-3">
                      <span className="mt-0.5 shrink-0 text-ed-mint-ink">
                        <I.Check size={16} />
                      </span>
                      {item}
                    </li>
                  ))}
                </ul>
              </div>
              <div className="mt-8 flex items-start gap-3 border-t border-ed-line pt-6 text-sm text-ed-body">
                <I.ShieldCheck size={24} />
                <p className="leading-relaxed">
                  Student details stay access-controlled. College-facing contact details remain
                  masked.
                </p>
              </div>
            </div>
            <div className="min-w-0">
              <PartnerRegistrationForm submitLabel="Join as a Founding Partner" />
            </div>
          </EdContainer>
        </section>
      </div>
    </EdPage>
  );
}
