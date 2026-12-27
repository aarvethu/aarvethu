"use client";
import { useState } from "react";
import { CheckCircle2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { RadioGroup, RadioGroupItem } from "@/components/ui/radio-group";
import { Label } from "@/components/ui/label";
import { Callout, DL, FileField, Go, Status, Steps, useGo } from "@/kit/ui";
import { Checkout } from "@/kit/checkout";
import { setRole, tx, no, useDb, useSession } from "@/services";
import { useLocation } from "@/lib/nav";
import { PLATFORM_FEE, inr } from "@/domain/rules";
import { PublicShell, Wrap, AskGuide } from "@/screens/public";

const TERMINAL = ["rejected", "withdrawn", "refunded", "expired", "refund_pending"];

export function ApplyScreen({ slug }: { slug: string }) {
  const db = useDb();
  const s = useSession();
  const go = useGo();
  const loc = useLocation();
  const c = db.colleges.find((x) => x.slug === slug);
  const me = db.students.find((x) => x.id === s.studentId);
  const [courseId, setCourse] = useState(() => new URLSearchParams(loc.searchStr).get("course") ?? "");
  const draft0 = db.applications.find((a) => a.studentId === s.studentId && a.collegeId === c?.id && a.courseId === courseId && a.status === "draft");
  const [step, setStep] = useState(() => draft0?.step ?? 0);
  const [pay, setPay] = useState(false);
  const [appId, setAppId] = useState<string | null>(null);
  const [checked, setChecked] = useState(false);

  if (!c) {
    return (
      <PublicShell>
        <Wrap className="py-20 text-center">
          <h1 className="text-2xl font-bold">College not found</h1>
          <Button className="mt-4" asChild><Go href="/colleges">Browse colleges</Go></Button>
        </Wrap>
      </PublicShell>
    );
  }
  if (c.listingType !== "verified_partner" || !c.published) {
    return (
      <PublicShell>
        <Wrap className="max-w-xl py-16">
          <h1 className="text-2xl font-bold">You can't apply to {c.name} here</h1>
          <p className="mt-2 text-muted-foreground">
            This college takes applications through its own process. A verified guide will walk you through it, free.{" "}
            <span className="idcode">(NOT_PARTNER)</span>
          </p>
          <div className="mt-5"><AskGuide college={c} compact /></div>
        </Wrap>
      </PublicShell>
    );
  }
  if (s.role !== "student" || !me) {
    return (
      <PublicShell>
        <Wrap className="max-w-xl py-16">
          <h1 className="text-2xl font-bold">Sign in to apply to {c.name}</h1>
          <p className="mt-2 text-muted-foreground">Applications are tied to your student account so you can track every step.</p>
          <div className="mt-5 flex flex-wrap gap-2">
            <Button asChild><Go href="/login">Sign in</Go></Button>
            <Button variant="outline" asChild><Go href="/register">Register free</Go></Button>
            <Button variant="ghost" onClick={() => setRole("student")}>Continue as the demo student</Button>
          </div>
        </Wrap>
      </PublicShell>
    );
  }

  const course = c.courses.find((x) => x.id === courseId);
  const active = db.applications.find((a) => a.studentId === me.id && a.collegeId === c.id && a.courseId === courseId && a.status !== "draft" && !TERMINAL.includes(a.status));
  const submitted = appId ? db.applications.find((a) => a.id === appId) : undefined;
  const doc = me.docs.find((d) => d.type === "Class 12 marksheet" && d.status !== "rejected");
  const elig = !course
    ? null
    : !me.pct
      ? { ok: false, why: "Add your Class 12 marks to check eligibility." }
      : me.pct < (course.level === "PG" ? 55 : 50)
        ? { ok: false, why: `This course needs at least ${course.level === "PG" ? 55 : 50}% in the qualifying exam. Your profile shows ${me.pct}%.` }
        : (course.name.startsWith("MBBS") || course.name.includes("Nursing") || course.name.includes("Pharm")) && !me.stream.includes("Bio")
          ? { ok: false, why: "This course needs Biology in Class 12." }
          : { ok: true, why: `You meet the minimum for ${course.name}. Last year's closing cutoff was ${course.cutoff} out of 200.` };

  const save = (st: number, quiet = true) =>
    tx(
      { action: "application.draft.save", entity: "application", id: `${c.id}/${courseId}`, silent: quiet, ok: "Draft saved — continue any time from your dashboard" },
      (d) => {
        const x = d.applications.find((a) => a.studentId === me.id && a.collegeId === c.id && a.courseId === courseId && a.status === "draft");
        if (x) {
          x.step = st;
          x.updatedAt = Date.now();
        } else
          d.applications.unshift({
            id: `ARV-APP-${new Date().getFullYear()}-${String(4000 + d.applications.length + 1).padStart(6, "0")}`,
            studentId: me.id,
            collegeId: c.id,
            courseId,
            status: "draft",
            createdAt: Date.now(),
            updatedAt: Date.now(),
            fee: c.appFee,
            platformFee: PLATFORM_FEE,
            revealed: false,
            timeline: [{ at: Date.now(), label: "Application started", by: me.name }],
            slaDueAt: Date.now() + 5 * 86_400_000,
            step: st,
          });
      },
    );
  const next = (n: number) => {
    save(n);
    setStep(n);
  };
  const submit = () => {
    let id = "";
    if (
      tx({ action: "application.submit", entity: "application", id: `${c.id}/${courseId}`, ok: "Application submitted — pay the fee to send it to the college" }, (d) => {
        if (d.applications.some((a) => a.studentId === me.id && a.collegeId === c.id && a.courseId === courseId && a.status !== "draft" && !TERMINAL.includes(a.status))) no("DUPLICATE_ACTIVE");
        const x = d.applications.find((a) => a.studentId === me.id && a.collegeId === c.id && a.courseId === courseId && a.status === "draft");
        if (!x) no("NOT_FOUND");
        x.status = "submitted";
        x.updatedAt = Date.now();
        delete x.step;
        x.timeline.push({ at: Date.now(), label: "Application submitted", by: me.name });
        id = x.id;
      })
    ) {
      setAppId(id);
      setPay(true);
    }
  };

  return (
    <PublicShell>
      <Wrap className="max-w-3xl py-8">
        <Go href={`/colleges/${c.slug}`} className="text-sm text-muted-foreground hover:text-primary">← Back to {c.name}</Go>
        <h1 className="mt-2 text-3xl font-bold">Apply to {c.name}</h1>
        {submitted && submitted.status !== "submitted" ? (
          <div className="mt-6 border-l-4 border-ok bg-ok-soft p-5">
            <CheckCircle2 className="size-8 text-ok" />
            <h2 className="mt-2 text-xl font-bold">Your application is with the college</h2>
            <p className="mt-1 text-sm">
              Reference <span className="idcode font-bold">{submitted.id}</span>. {c.name} reviews fee-paid applications within 5 working days. We'll notify you at every step.
            </p>
            <div className="mt-4 flex flex-wrap gap-2">
              <Button asChild><Go href={`/student/applications?id=${submitted.id}`}>Open my application</Go></Button>
              <Button variant="outline" asChild><Go href="/colleges">Apply to another college</Go></Button>
            </div>
          </div>
        ) : submitted ? (
          <div className="mt-6">
            <Callout t="info" title="Submitted — fee not paid yet" action={<Button onClick={() => setPay(true)}>Pay {inr(c.appFee + PLATFORM_FEE)}</Button>}>
              The college sees your application once the fee is paid. You can also pay later from My applications.
            </Callout>
            <Button variant="outline" asChild><Go href={`/student/applications?id=${submitted.id}`}>Open my application</Go></Button>
          </div>
        ) : (
          <>
            <div className="mt-5">
              <Steps steps={["Course", "Eligibility", "Your details", "Documents", "Review and pay"]} current={step} />
            </div>
            {step === 0 ? (
              <section>
                <h2 className="text-xl font-semibold">Which course?</h2>
                {c.courses.filter((x) => x.active).length ? (
                  <RadioGroup value={courseId} onValueChange={(v) => { setCourse(v); setChecked(false); }} className="mt-3 gap-0 divide-y aur-data-card">
                    {c.courses.filter((x) => x.active).map((x) => (
                      <Label key={x.id} className="flex cursor-pointer items-center gap-3 py-3 font-normal">
                        <RadioGroupItem value={x.id} />
                        <span className="min-w-0 flex-1">
                          <span className="block font-medium">{x.name}</span>
                          <span className="text-sm text-muted-foreground">{x.years} years · {inr(x.feeYr)} a year · {x.seats - x.filled} seats left</span>
                        </span>
                      </Label>
                    ))}
                  </RadioGroup>
                ) : (
                  <p className="mt-3 text-muted-foreground">This college hasn't published its courses yet.</p>
                )}
                {active ? (
                  <Callout t="warn" title="You already have an application for this course" action={<Button size="sm" variant="outline" asChild><Go href={`/student/applications?id=${active.id}`}>Open it</Go></Button>}>
                    One active application per course. <Status v={active.status} /> <span className="idcode">(DUPLICATE_ACTIVE)</span>
                  </Callout>
                ) : null}
                <div className="mt-4 flex gap-2">
                  <Button disabled={!course || !!active} onClick={() => next(1)}>Continue</Button>
                  <Button variant="ghost" asChild><Go href="/guides">Not sure? Ask a guide</Go></Button>
                </div>
              </section>
            ) : null}
            {step === 1 && course ? (
              <section>
                <h2 className="text-xl font-semibold">Eligibility for {course.name}</h2>
                <p className="mt-1 text-sm text-muted-foreground">Checked against your profile. Nothing is saved or sent to the college.</p>
                <DL rows={[["Class 12", me.pct ? `${me.pct}%` : "Not added"], ["Stream", me.stream || "Not added"], ["Community", me.category || "Not added"]]} />
                <div className="mt-3"><Button variant="outline" onClick={() => setChecked(true)}>Check eligibility</Button></div>
                {checked && elig ? (
                  <div className="mt-3">
                    <Callout t={elig.ok ? "ok" : "bad"} title={elig.ok ? "You're eligible" : "You may not be eligible"} action={!elig.ok ? <Button size="sm" variant="outline" asChild><Go href="/student/profile">Update profile</Go></Button> : undefined}>
                      {elig.why}
                      {!elig.ok ? <span className="idcode"> (NOT_ELIGIBLE)</span> : null}
                    </Callout>
                  </div>
                ) : null}
                <div className="mt-4 flex gap-2">
                  <Button variant="outline" onClick={() => setStep(0)}>Back</Button>
                  <Button disabled={!checked || !elig?.ok} onClick={() => next(2)}>Continue</Button>
                </div>
              </section>
            ) : null}
            {step === 2 ? (
              <section>
                <h2 className="text-xl font-semibold">Your details</h2>
                <p className="mt-1 text-sm text-muted-foreground">Taken from your profile. The college sees your student code first; your contact is revealed only through a recorded action.</p>
                <div className="mt-3">
                  <DL rows={[["Name", me.name], ["Student code", <span key="c" className="idcode">{me.code}</span>], ["Date of birth", me.dob || "Missing"], ["City", me.city || "Missing"], ["School", me.school || "Missing"], ["Mobile", `+91 ${me.mobile}`]]} />
                </div>
                {!me.dob || !me.city ? (
                  <Callout t="warn" title="Some details are missing" action={<Button size="sm" variant="outline" asChild><Go href="/student/profile">Complete profile</Go></Button>}>
                    Colleges may ask for these later.
                  </Callout>
                ) : null}
                <div className="mt-4 flex gap-2">
                  <Button variant="outline" onClick={() => setStep(1)}>Back</Button>
                  <Button onClick={() => next(3)}>Continue</Button>
                  <Button variant="ghost" onClick={() => save(2, false)}>Save draft</Button>
                </div>
              </section>
            ) : null}
            {step === 3 ? (
              <section>
                <h2 className="text-xl font-semibold">Documents</h2>
                {doc ? (
                  <Callout t="ok" title="Class 12 marksheet on file">{doc.name} · <Status v={doc.status} /></Callout>
                ) : (
                  <div className="mt-3 max-w-md">
                    <FileField
                      label="Class 12 marksheet"
                      onPick={(f) =>
                        tx({ action: "student.kyc.upload", entity: "student", id: me.code, ok: "Marksheet uploaded" }, (d) => {
                          const x = d.students.find((y) => y.id === me.id);
                          if (x) x.docs.unshift({ id: `sd-${++d.seq}`, type: "Class 12 marksheet", name: f.name, sizeKb: f.sizeKb, status: "uploaded", at: Date.now() });
                        })
                      }
                    />
                  </div>
                )}
                <p className="mt-2 text-sm text-muted-foreground">
                  More documents? Add them under <Go href="/student/kyc" className="text-primary underline">Documents</Go> — they attach to every application.
                </p>
                <div className="mt-4 flex gap-2">
                  <Button variant="outline" onClick={() => setStep(2)}>Back</Button>
                  <Button disabled={!doc} onClick={() => next(4)}>Continue</Button>
                </div>
              </section>
            ) : null}
            {step === 4 && course ? (
              <section>
                <h2 className="text-xl font-semibold">Review and pay</h2>
                <div className="mt-3">
                  <DL rows={[["College", c.name], ["Course", course.name], ["Applicant", `${me.name} · ${me.code}`], ["Marksheet", doc?.name ?? "—"]]} />
                </div>
                <dl className="mt-4 max-w-md space-y-1.5 aur-data-card py-3 text-sm">
                  <div className="flex justify-between"><dt>Application fee (to the college)</dt><dd className="num">{inr(c.appFee)}</dd></div>
                  <div className="flex justify-between"><dt>Aarvethu platform fee</dt><dd className="num">{inr(PLATFORM_FEE)}</dd></div>
                  <div className="flex justify-between border-t pt-2 text-base font-semibold"><dt>Total</dt><dd className="num">{inr(c.appFee + PLATFORM_FEE)}</dd></div>
                </dl>
                <p className="mt-2 max-w-md text-xs text-muted-foreground">
                  If you cancel within 30 days, 60% of the application fee ({inr(Math.round(c.appFee * 0.6))}) is refunded. The platform fee isn't refundable.
                </p>
                <div className="mt-4 flex gap-2">
                  <Button variant="outline" onClick={() => setStep(3)}>Back</Button>
                  <Button size="lg" onClick={submit}>Submit and pay {inr(c.appFee + PLATFORM_FEE)}</Button>
                </div>
              </section>
            ) : null}
          </>
        )}
        {appId ? (
          <Checkout
            open={pay}
            onClose={() => setPay(false)}
            title="Application fee"
            lines={[[`Application fee — ${c.name}`, c.appFee], ["Aarvethu platform fee", PLATFORM_FEE]]}
            spec={{ purpose: "application_fee", refId: appId, amount: c.appFee + PLATFORM_FEE }}
          />
        ) : null}
        <p className="mt-10 border-t pt-4 text-sm text-muted-foreground">
          Stuck? <button className="text-primary underline" onClick={() => go("/student/guidance")}>Open guidance</button> or <Go href="/student/support" className="text-primary underline">raise a ticket</Go>.
        </p>
      </Wrap>
    </PublicShell>
  );
}
