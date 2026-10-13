// /contact — the operator's contact and grievance page.
//
// This page exists because a marketplace that takes money has to publish who
// operates it, where it is, how to reach support, and who the Grievance Officer
// is with the timelines they will answer by. Both the Consumer Protection
// (E-commerce) Rules 2020 and the IT Rules 2021 require the grievance officer and
// an escalation avenue to be published; the DPDP Act requires the grievance
// contact inside the privacy notice, which links here.
//
// Until now the footer offered a single mailto: and the phone number, refund
// address and grievance address existed only inside a SQL seed — published
// nowhere a visitor could reach. Every value here comes from lib/company.ts so
// this page, the footer and the published legal documents cannot drift apart.
'use client';
import { useRouter } from 'next/navigation';
import { Btn } from '@/components/ui';
import { I } from '@/components/ui/icons';
import { StudentCard } from '@/components/ui/student-card';
import { StudentBadge } from '@/components/ui/student-feedback';
import { PageHero } from '@/components/marketing/page-hero';
import { MarketingSection } from '@/components/marketing/section';
import { LuminaPageShell } from '@/components/ui/student-page-shell';
import {
  COMPANY_LEGAL_NAME,
  COMPANY_REGISTERED_OFFICE,
  COMPANY_SUPPORT_EMAIL,
  COMPANY_SUPPORT_HOURS,
  COMPANY_SUPPORT_PHONE,
  COMPANY_TRADING_NAME,
  EXTERNAL_ESCALATION,
  GRIEVANCE_ACK_DAYS,
  GRIEVANCE_OFFICER_DESIGNATION,
  GRIEVANCE_OFFICER_EMAIL,
  GRIEVANCE_ESCALATION,
  GRIEVANCE_RESOLVE_DAYS,
  REFUND_EMAIL,
  grievanceMailto,
  supportMailto,
} from '@/lib/company';

// A published, clickable detail row. Deliberately not a form: every route here
// ends at a real person, and a contact form nobody reads is worse than a
// working phone number and mailbox.
function ContactRow({
  icon,
  label,
  value,
  href,
  note,
}: {
  icon: React.ReactNode;
  label: string;
  value: string;
  href?: string;
  note?: string;
}) {
  const body = (
    <span className="flex items-start gap-4">
      <span className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-lumina-primary/10 text-lumina-primary">
        {icon}
      </span>
      <span className="min-w-0">
        <span className="block text-xs font-bold uppercase tracking-wide text-lumina-muted-foreground">
          {label}
        </span>
        <span className="mt-0.5 block text-sm font-semibold break-words text-lumina-foreground">
          {value}
        </span>
        {note && (
          <span className="mt-0.5 block text-xs leading-relaxed text-lumina-muted-foreground">
            {note}
          </span>
        )}
      </span>
    </span>
  );
  return (
    <div className="p-5">
      {href ? (
        <a href={href} className="block transition-opacity hover:opacity-80">
          {body}
        </a>
      ) : (
        body
      )}
    </div>
  );
}

export default function ContactPage() {
  const router = useRouter();

  return (
    <LuminaPageShell maxWidth="page" dock={false} className="!p-0">
      <PageHero
        eyebrow="Contact & grievances"
        title="Reach us, and reach us if we get something wrong."
        lead={`${COMPANY_TRADING_NAME} is operated by ${COMPANY_LEGAL_NAME}. Below is the operator's address, the support line, the Grievance Officer, and where to go if our answer does not satisfy you.`}
      />

      <MarketingSection size="sm">
        <div className="grid gap-4 lg:grid-cols-2">
          <StudentCard className="divide-y divide-lumina-border">
            <div className="p-5">
              <p className="text-sm font-bold text-lumina-foreground">Support</p>
              <p className="mt-1 text-sm leading-relaxed text-lumina-muted-foreground">
                For an application, a fee, a refund or anything that is not yet a
                formal complaint. This is the fastest route to a human.
              </p>
            </div>
            <ContactRow
              icon={<I.Phone size={18} />}
              label="Phone"
              value={COMPANY_SUPPORT_PHONE}
              href={`tel:${COMPANY_SUPPORT_PHONE}`}
              note={COMPANY_SUPPORT_HOURS}
            />
            <ContactRow
              icon={<I.Mail size={18} />}
              label="Email"
              value={COMPANY_SUPPORT_EMAIL}
              href={supportMailto()}
            />
            <ContactRow
              icon={<I.Wallet size={18} />}
              label="Refunds & cancellation"
              value={REFUND_EMAIL}
              href={`mailto:${REFUND_EMAIL}`}
              note="Refund and cancellation decisions belong to the college that holds the fee; this mailbox routes the request."
            />
          </StudentCard>

          <StudentCard className="divide-y divide-lumina-border">
            <div className="p-5">
              <p className="flex items-center gap-2 text-sm font-bold text-lumina-foreground">
                {GRIEVANCE_OFFICER_DESIGNATION}
                <StudentBadge variant="success">Named</StudentBadge>
              </p>
              <p className="mt-1 text-sm leading-relaxed text-lumina-muted-foreground">
                For a formal complaint about AARVETHU itself — how we handled your
                data, how we handled your money, or how we treated you. You do not
                have to use support first.
              </p>
            </div>
            <ContactRow
              icon={<I.Scale size={18} />}
              label="Email"
              value={GRIEVANCE_OFFICER_EMAIL}
              href={grievanceMailto()}
              note={`We acknowledge within ${GRIEVANCE_ACK_DAYS} and resolve within ${GRIEVANCE_RESOLVE_DAYS}.`}
            />
            <ContactRow
              icon={<I.MapPin size={18} />}
              label="Registered office"
              value={COMPANY_REGISTERED_OFFICE}
              note="A notice may be served here by post."
            />
            <ContactRow
              icon={<I.Globe size={18} />}
              label="Operator"
              value={COMPANY_LEGAL_NAME}
            />
          </StudentCard>
        </div>
      </MarketingSection>

      {/* The ladder, then the external bodies. Publishing only the first mailbox
          is what makes a grievance process a dead end; this is the part a
          regulator looks for. */}
      <MarketingSection
        eyebrow="If we do not resolve it"
        title="Escalate up, then go further."
        lead="Our own escalation ladder is published below. If you have been through it and are still not satisfied, you can take the complaint to a statutory body — you do not need our permission to do so."
      >
        <div className="grid gap-4 lg:grid-cols-2">
          <StudentCard className="p-6 md:p-7">
            <p className="text-sm font-bold text-lumina-foreground">Inside AARVETHU</p>
            <ol className="mt-4 space-y-4">
              {GRIEVANCE_ESCALATION.map((level, i) => (
                <li key={level.step} className="flex gap-3">
                  <span className="grid h-7 w-7 shrink-0 place-items-center rounded-full bg-lumina-primary/10 text-xs font-bold text-lumina-primary">
                    {level.step}
                  </span>
                  <span className="min-w-0">
                    <span className="block text-sm font-semibold text-lumina-foreground">
                      {level.role}
                    </span>
                    <span className="block text-xs break-words text-lumina-muted-foreground">
                      {level.email}
                    </span>
                    {i === GRIEVANCE_ESCALATION.length - 1 && (
                      <span className="mt-0.5 block text-xs leading-relaxed text-lumina-muted-foreground">
                        The Managing Director is the final internal escalation for any
                        grievance.
                      </span>
                    )}
                  </span>
                </li>
              ))}
            </ol>
          </StudentCard>

          <StudentCard className="divide-y divide-lumina-border">
            <div className="p-5">
              <p className="text-sm font-bold text-lumina-foreground">
                Statutory bodies
              </p>
              <p className="mt-1 text-sm leading-relaxed text-lumina-muted-foreground">
                Independent of AARVETHU. Use whichever body covers what went wrong.
              </p>
            </div>
            {EXTERNAL_ESCALATION.map((body) => (
              <div key={body.body} className="p-5">
                <a
                  href={body.url}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="group flex items-start justify-between gap-3"
                >
                  <span className="min-w-0">
                    <span className="block text-sm font-semibold text-lumina-foreground">
                      {body.body}
                    </span>
                    <span className="mt-0.5 block text-xs leading-relaxed text-lumina-muted-foreground">
                      {body.description}
                    </span>
                  </span>
                  <I.ExternalLink
                    size={16}
                    className="mt-0.5 shrink-0 text-lumina-muted-foreground transition-colors group-hover:text-lumina-foreground"
                  />
                </a>
              </div>
            ))}
          </StudentCard>
        </div>
      </MarketingSection>

      {/* The full published documents sit one click away: a visitor who arrived
          here to complain about data or money needs the actual text, not a
          summary. */}
      <MarketingSection size="sm">
        <StudentCard className="p-6 md:p-7">
          <p className="text-sm font-bold text-lumina-foreground">
            What we commit to
          </p>
          <ul className="mt-3 space-y-2">
            {[
              `Support queries: acknowledged within 1 working day, resolved within 7.`,
              `Refund and cancellation requests: acknowledged within ${GRIEVANCE_ACK_DAYS}, decided within 15 working days.`,
              `Data requests and grievances: acknowledged within ${GRIEVANCE_ACK_DAYS}, answered within ${GRIEVANCE_RESOLVE_DAYS}.`,
            ].map((line) => (
              <li key={line} className="flex items-start gap-2">
                <I.CheckCircle size={16} className="mt-0.5 shrink-0 text-lumina-primary" />
                <span className="text-sm leading-relaxed text-lumina-muted-foreground">
                  {line}
                </span>
              </li>
            ))}
          </ul>
          <div className="mt-5 flex flex-wrap gap-3">
            <Btn variant="outline" onClick={() => router.push('/support-sla')}>
              Service levels & timelines
            </Btn>
            <Btn variant="outline" onClick={() => router.push('/privacy')}>
              Privacy Notice
            </Btn>
            <Btn variant="outline" onClick={() => router.push('/refund-policy')}>
              Refund Policy
            </Btn>
          </div>
        </StudentCard>
      </MarketingSection>
    </LuminaPageShell>
  );
}