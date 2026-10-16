'use client';
// /contact — the operator's contact and grievance page.
//
// This page exists because a marketplace that takes money has to publish who
// operates it, where it is, how to reach support, and who the Grievance Officer
// is with the timelines they will answer by. Both the Consumer Protection
// (E-commerce) Rules 2020 and the IT Rules 2021 require the grievance officer to
// be published; the DPDP Act requires the grievance contact inside the privacy
// notice, which links here.
//
// One source composes the page (user-directed 2026-10-13): the structured
// operator facts come from system.app_config 'company_profile' via
// GET /api/legal/company-profile, with lib/company.ts as documented fallback
// defaults so the page never renders blank. The former DB-managed `contact`
// legal document body and the statutory-body escalation section were removed
// (user-directed 2026-10-13).

import { useRouter } from 'next/navigation';
import { I } from '@/components/ui/icons';
import { EdPage, EdHero, EdSection } from '@/components/editorial/kit';
import supportArt from '@/assets/illustrations/support.jpg';
import { useCompanyProfile } from '@/hooks/use-legal-doc';
import {
  COMPANY_LEGAL_NAME,
  COMPANY_REGISTERED_OFFICE,
  COMPANY_SUPPORT_EMAIL,
  COMPANY_SUPPORT_HOURS,
  COMPANY_SUPPORT_PHONE,
  COMPANY_TRADING_NAME,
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
      <span className="grid h-11 w-11 shrink-0 place-items-center rounded-2xl bg-ed-sky text-ed-blue">
        {icon}
      </span>
      <span className="min-w-0">
        <span className="block text-[11px] font-bold uppercase tracking-[0.14em] text-ed-soft">
          {label}
        </span>
        <span className="mt-0.5 block text-base font-semibold break-words text-ed-ink">
          {value}
        </span>
        {note && (
          <span className="mt-0.5 block text-sm leading-relaxed text-ed-body">
            {note}
          </span>
        )}
      </span>
    </span>
  );
  return (
    <div className="px-6 py-5">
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
    <EdPage>
      <EdHero
        eyebrow="Contact & grievances"
        title="Real people, real answers —"
        highlight="on a timeline."
        lead={`${tradingName} is operated by ${legalName}. Reach support for anything day-to-day, or our Grievance Officer if we got something wrong.`}
        image={supportArt}
        imageAlt="A friendly support agent with a headset answering messages"
        tone="mint"
        actions={
          <>
            <a href={supportMailto} className="inline-flex h-12 items-center gap-2 rounded-full bg-ed-orange px-6 text-sm font-semibold text-white shadow-[0_10px_24px_-12px_rgba(255,102,0,0.7)] transition-colors hover:bg-ed-orange-deep">
              <I.Mail size={16} /> Email support
            </a>
            <a href={`tel:${supportPhone}`} className="inline-flex h-12 items-center gap-2 rounded-full border border-ed-line bg-ed-paper px-6 text-sm font-semibold text-ed-ink transition-colors hover:border-ed-ink">
              <I.Phone size={16} /> {supportPhone}
            </a>
          </>
        }
        meta={
          <span className="rounded-full bg-ed-mint px-3 py-1.5 text-xs font-semibold text-ed-mint-ink">
            Acknowledged within {ackDays} · resolved within {resolveDays}
          </span>
        }
      />

      <EdSection band eyebrow="Two routes" title="Pick the door that fits your question.">
        <div className="grid gap-5 lg:grid-cols-2">
          <div className="ed-card divide-y divide-ed-line overflow-hidden">
            <div className="bg-ed-sky/60 p-6 md:p-8">
              <span className="text-xs font-bold uppercase tracking-[0.14em] text-ed-blue">Everyday help</span>
              <p className="mt-2 font-display text-2xl font-bold">Support</p>
              <p className="mt-2 text-sm leading-relaxed text-ed-body">
                For an application, a fee, a refund or anything that is not yet a formal complaint. The fastest route to a human.
              </p>
            </div>
            <ContactRow icon={<I.Phone size={18} />} label="Phone" value={supportPhone} href={`tel:${supportPhone}`} note={supportHours} />
            <ContactRow icon={<I.Mail size={18} />} label="Email" value={supportEmail} href={supportMailto} />
            <ContactRow
              icon={<I.Wallet size={18} />}
              label="Refunds & cancellation"
              value={refundEmail}
              href={`mailto:${refundEmail}`}
              note="Refund decisions belong to the college that holds the fee; this mailbox routes the request."
            />
          </div>

          <div className="ed-card divide-y divide-ed-line overflow-hidden">
            <div className="bg-ed-butter/60 p-6 md:p-8">
              <span className="text-xs font-bold uppercase tracking-[0.14em] text-ed-ink">Formal complaint</span>
              <p className="mt-2 font-display text-2xl font-bold">{grievanceDesignation}</p>
              <p className="mt-2 text-sm leading-relaxed text-ed-body">
                About how we handled your data, your money, or how we treated you. You do not have to use support first.
              </p>
            </div>
            <ContactRow
              icon={<I.Scale size={18} />}
              label="Email"
              value={grievanceEmail}
              href={grievanceMailto}
              note={`We acknowledge within ${ackDays} and resolve within ${resolveDays}.`}
            />
            <ContactRow icon={<I.MapPin size={18} />} label="Registered office" value={office} note="A notice may be served here by post." />
            <ContactRow icon={<I.Globe size={18} />} label="Operator" value={legalName} />
          </div>
        </div>
      </EdSection>

      <EdSection eyebrow="In writing" title="What we commit to is versioned and dated.">
        <div className="grid gap-4 md:grid-cols-3">
          {[
            { href: '/support-sla', t: 'Service levels & timelines', d: 'Review, support, refund and appeal timelines.' },
            { href: '/privacy', t: 'Privacy Notice', d: 'What we collect, why, and your rights over it.' },
            { href: '/refund-policy', t: 'Refund Policy', d: 'What comes back, how much, and how fast.' },
          ].map((d) => (
            <button key={d.href} onClick={() => router.push(d.href)} className="ed-card ed-lift p-6 text-left">
              <I.File size={20} className="text-ed-blue" />
              <p className="mt-4 font-display text-lg font-bold">{d.t}</p>
              <p className="mt-1 text-sm text-ed-body">{d.d}</p>
              <span className="mt-4 inline-flex items-center gap-1 text-sm font-semibold text-ed-blue">Read <I.ArrowR size={14} /></span>
            </button>
          ))}
        </div>
      </EdSection>
    </EdPage>
  );
}
