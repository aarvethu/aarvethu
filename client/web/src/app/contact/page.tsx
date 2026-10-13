// /contact — the operator's contact and grievance page.
//
// This page exists because a marketplace that takes money has to publish who
// operates it, where it is, how to reach support, and who the Grievance Officer
// is with the timelines they will answer by. Both the Consumer Protection
// (E-commerce) Rules 2020 and the IT Rules 2021 require the grievance officer and
// an escalation avenue to be published; the DPDP Act requires the grievance
// contact inside the privacy notice, which links here.
//
// Two sources compose the page (user-directed 2026-10-13):
//   · the structured operator facts come from system.app_config
//     'company_profile' via GET /api/legal/company-profile, with
//     lib/company.ts as documented fallback defaults so the page never renders
//     blank; and
//   · the editable prose body is the DB-managed `contact` legal document
//     (migration 083/084) rendered through <RichText>, so an address or a
//     commitment can be corrected from the admin console as a new version
//     instead of a client release.
// The escalation *ladders* to statutory bodies stay in code: they are outbound
// links, not copy.
'use client';
import { useRouter } from 'next/navigation';
import { Btn } from '@/components/ui';
import { I } from '@/components/ui/icons';
import { StudentCard } from '@/components/ui/student-card';
import { StudentBadge } from '@/components/ui/student-feedback';
import { PageHero } from '@/components/marketing/page-hero';
import { MarketingSection } from '@/components/marketing/section';
import { LuminaPageShell } from '@/components/ui/student-page-shell';
import { RichText } from '@/components/rich-text';
import { useCompanyProfile, useLegalDoc } from '@/hooks/use-legal-doc';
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
  GRIEVANCE_RESOLVE_DAYS,
  REFUND_EMAIL,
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
  const { data: profile } = useCompanyProfile();
  const { data: contactDoc } = useLegalDoc('contact');

  // Server profile wins; lib/company.ts is the documented fallback.
  const legalName = profile?.legal_name || COMPANY_LEGAL_NAME;
  const tradingName = profile?.trading_name || COMPANY_TRADING_NAME;
  const office = profile?.registered_office || COMPANY_REGISTERED_OFFICE;
  const supportEmail = profile?.support_email || COMPANY_SUPPORT_EMAIL;
  const supportPhone = profile?.support_phone || COMPANY_SUPPORT_PHONE;
  const supportHours = profile?.support_hours || COMPANY_SUPPORT_HOURS;
  const grievanceDesignation = profile?.grievance_designation || GRIEVANCE_OFFICER_DESIGNATION;
  const grievanceEmail = profile?.grievance_email || GRIEVANCE_OFFICER_EMAIL;
  const refundEmail = profile?.refund_email || REFUND_EMAIL;
  const ackDays = profile?.grievance_ack_days || GRIEVANCE_ACK_DAYS;
  const resolveDays = profile?.grievance_resolve_days || GRIEVANCE_RESOLVE_DAYS;

  const supportMailto = `mailto:${supportEmail}?subject=${encodeURIComponent('AARVETHU support request')}`;
  const grievanceMailto = `mailto:${grievanceEmail}?subject=${encodeURIComponent(
    'Grievance — please reference my email address and the date of the issue',
  )}`;

  return (
    <LuminaPageShell maxWidth="page" dock={false} className="!p-0">
      <PageHero
        eyebrow="Contact & grievances"
        title="Reach us, and reach us if we get something wrong."
        lead={`${tradingName} is operated by ${legalName}. Below is the operator's address, the support line, the Grievance Officer, and where to go if our answer does not satisfy you.`}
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
              value={supportPhone}
              href={`tel:${supportPhone}`}
              note={supportHours}
            />
            <ContactRow
              icon={<I.Mail size={18} />}
              label="Email"
              value={supportEmail}
              href={supportMailto}
            />
            <ContactRow
              icon={<I.Wallet size={18} />}
              label="Refunds & cancellation"
              value={refundEmail}
              href={`mailto:${refundEmail}`}
              note="Refund and cancellation decisions belong to the college that holds the fee; this mailbox routes the request."
            />
          </StudentCard>

          <StudentCard className="divide-y divide-lumina-border">
            <div className="p-5">
              <p className="flex items-center gap-2 text-sm font-bold text-lumina-foreground">
                {grievanceDesignation}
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
              value={grievanceEmail}
              href={grievanceMailto}
              note={`We acknowledge within ${ackDays} and resolve within ${resolveDays}.`}
            />
            <ContactRow
              icon={<I.MapPin size={18} />}
              label="Registered office"
              value={office}
              note="A notice may be served here by post."
            />
            <ContactRow
              icon={<I.Globe size={18} />}
              label="Operator"
              value={legalName}
            />
          </StudentCard>
        </div>
      </MarketingSection>

      {/* Statutory bodies: publishing only the first mailbox is what makes a
          grievance process a dead end; this is the part a regulator looks for. */}
      <MarketingSection
        eyebrow="If we do not resolve it"
        title="You are not bound by our internal ladder."
        lead="Our own escalation ladder — Grievance Officer, then Head of Data Protection, then the Managing Director — is published below. If you have been through it and are still not satisfied, you can take the complaint to a statutory body, without our permission."
      >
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
      </MarketingSection>

      {/* The editable body: the escalation ladder and our service commitments,
          managed from the admin console as a versioned document. */}
      {contactDoc && (
        <MarketingSection size="sm">
          <StudentCard className="p-6 md:p-8">
            <div className="mb-3 flex flex-wrap items-center gap-2">
              <StudentBadge variant="info">Version {contactDoc.version}</StudentBadge>
              <StudentBadge variant="info">Effective {contactDoc.effective_date}</StudentBadge>
            </div>
            <RichText content={contactDoc.content} />
          </StudentCard>
        </MarketingSection>
      )}

      {/* The full published documents sit one click away: a visitor who arrived
          here to complain about data or money needs the actual text. */}
      <MarketingSection size="sm">
        <StudentCard className="p-6 md:p-7">
          <p className="text-sm font-bold text-lumina-foreground">The full documents</p>
          <p className="mt-1 text-sm leading-relaxed text-lumina-muted-foreground">
            What we commit to is written down, versioned and dated. Read the real text.
          </p>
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