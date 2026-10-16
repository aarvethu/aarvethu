'use client';
// Public guidance presentation; the existing dialog and signed-in dispatch own behavior.
import { useState } from "react";
import { DemoTag } from "@/components/ui";
import { I } from "@/components/ui/icons";
import {
  EdPage,
  EdHeading,
  EdSection,
  EdContainer,
  EdButton,
  EdDefinitions,
  EdClosing,
} from "@/components/editorial/kit";
import { AskAGuideDialog } from "@/components/ask-a-guide-dialog";
import guidesArt from "@/assets/illustrations/guidance-discussion.jpg";

const QUESTIONS: { q: string; a: string }[] = [
  {
    q: "Is someone going to keep calling me?",
    a: "No. Your number stays private until you grant access, and contact runs through the platform. That privacy rule is the entire reason this works.",
  },
  {
    q: "What does this actually cost?",
    a: "Asking is free. Signed-in students hold 100 of their 500 signup credits against a request — cancel while pending and it comes back. Credits are a sandbox ledger; no real money is collected.",
  },
  {
    q: "Is this just AI?",
    a: "No. The AARVETHU Assistant in the app is AI and says so itself. A guide is a verified consultant — a human who picks up your request and answers as a person.",
  },
];

export function GuidesPublic() {
  const [askOpen, setAskOpen] = useState(false);
  return (
    <EdPage>
      <div className="public-content">
        <EdHeading
          label="Admissions guidance"
          title="Talk to an AARVETHU Guide."
          lead="Discuss your scores, budget and college options with a consultant. A guide helps you review the choices—not decide for you."
        >
          <div className="flex flex-wrap items-center gap-5">
            <EdButton onClick={() => setAskOpen(true)}>
              Ask a Guide <I.ArrowR size={16} />
            </EdButton>
            <p className="text-xs text-ed-body">Free public enquiry · no account required</p>
          </div>
        </EdHeading>
        <EdSection>
          <div className="grid gap-10 lg:grid-cols-[0.8fr_1.2fr]">
            <div>
              <p className="text-xs font-semibold uppercase text-ed-blue">
                A practical conversation
              </p>
              <h2 className="mt-4 font-display text-3xl font-bold">
                Bring your questions.
                <br />
                Start with what matters.
              </h2>
              <img
                src={guidesArt.src}
                alt="Students discussing college options"
                width={1536}
                height={864}
                loading="lazy"
                className="mt-6 aspect-[16/9] w-full object-cover"
              />
            </div>
            <EdDefinitions
              items={[
                {
                  title: "Your shortlist",
                  description:
                    "Discuss the colleges you are considering and the differences that matter to you.",
                  icon: <I.Columns size={24} />,
                },
                {
                  title: "Scores and requirements",
                  description:
                    "Review your academic results alongside published eligibility and cutoffs.",
                  icon: <I.File size={24} />,
                },
                {
                  title: "Fees and budget",
                  description: "Discuss published fees and the costs to consider before applying.",
                  icon: <I.Wallet size={24} />,
                },
                {
                  title: "Application questions",
                  description: "Clarify documents, application stages and your next step.",
                  icon: <I.Clipboard size={24} />,
                },
              ]}
            />
          </div>
        </EdSection>
        <section className="border-y border-ed-line bg-ed-sky/30 py-10">
          <EdContainer>
            <h2 className="font-display text-2xl font-bold">
              From your question to a conversation.
            </h2>
            <ol className="mt-8 grid gap-8 md:grid-cols-3">
              {[
                {
                  title: "Send your enquiry",
                  text: "Share your name, mobile and verified email in the enquiry form.",
                },
                {
                  title: "A consultant takes the request",
                  text: "Your question reaches consultants; the first to take it is assigned.",
                },
                {
                  title: "You control access",
                  text: "Your profile and phone remain private until you grant access.",
                },
              ].map((item, i) => (
                <li key={item.title} className="border-t border-ed-line pt-5">
                  <span className="font-display text-3xl font-bold text-ed-blue">0{i + 1}</span>
                  <h3 className="mt-4 font-display text-xl font-bold">{item.title}</h3>
                  <p className="mt-3 text-sm leading-relaxed text-ed-body">{item.text}</p>
                </li>
              ))}
            </ol>
          </EdContainer>
        </section>
        <EdSection>
          <div className="grid gap-10 lg:grid-cols-[0.8fr_1.2fr]">
            <div>
              <p className="text-xs font-semibold uppercase text-ed-blue">Before you ask</p>
              <h2 className="mt-4 font-display text-3xl font-bold">Clear expectations.</h2>
              <p className="mt-4 text-sm leading-relaxed text-ed-body">
                Guidance does not guarantee admission. College decisions and published requirements
                still apply.
              </p>
              <div className="mt-5">
                <DemoTag />
              </div>
            </div>
            <EdDefinitions
              items={[
                {
                  title: "A public enquiry is free",
                  description: "No account or payment is needed to send the public enquiry.",
                },
                {
                  title: "Signed-in guidance uses credits",
                  description:
                    "A request holds 100 of the 500 free signup credits. Cancelling while pending returns the hold. Credits are a sandbox ledger; no real money moves.",
                },
                {
                  title: "Your contact stays private",
                  description: "Your phone and profile remain private until you grant access.",
                },
                {
                  title: "A guide is not the AI assistant",
                  description:
                    "A guide is a consultant. The in-app AARVETHU Assistant is a separate AI service.",
                },
              ]}
            />
          </div>
        </EdSection>
        <EdContainer>
          <div className="mb-12 border-t border-ed-line">
            {QUESTIONS.map((item) => (
              <details key={item.q} className="group border-b border-ed-line py-5">
                <summary className="flex cursor-pointer list-none items-center justify-between gap-4 font-semibold">
                  {item.q}
                  <I.Plus size={18} className="shrink-0 text-ed-blue group-open:rotate-45" />
                </summary>
                <p className="mt-4 max-w-3xl text-sm leading-relaxed text-ed-body">{item.a}</p>
              </details>
            ))}
          </div>
        </EdContainer>
        <EdClosing
          title="Talk through your options."
          lead="Share your contact details to start a guidance enquiry."
          action="Ask a Guide"
          onAction={() => setAskOpen(true)}
        />
        <AskAGuideDialog open={askOpen} onClose={() => setAskOpen(false)} />
      </div>
    </EdPage>
  );
}
