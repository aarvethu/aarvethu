// site-footer.tsx — full-width footer rendered on every non-console, non-login
// route (user-directed clarification, §6.1ar — the former PUBLIC_ROUTES allowlist
// omitted /colleges/*, so public SEO profiles rendered a header with no footer).
// Rebuilt on the shared PAGE_CONTAINER and its link IA now mirrors the logged-out
// TopBar (Home / About / Colleges / Terms / Refund Policy / Founding 100+ /
// Contact) so nav and footer stop disagreeing. Socials + legal row unchanged.
// Dark restyle (user-directed 2026-10-10): the footer is now near-black
// (FOOTER_BG #0A0A0A) with light text, a white/12 hairline, white headings and
// social chips on white/8 — a color-only change; the wordmark renders as a
// white silhouette (brightness(0) invert(1)) so it stays legible on black.
//
// Footer IA (user-directed 2026-10-13): "Contact" was a mailto: to one support
// mailbox, and the only legal links were Terms and the Refund Policy — so the
// operator's address, the Grievance Officer, the DPDP notice, the fee schedule
// and the timelines we commit to were all unreachable from the one surface every
// page already had. Contact is now a real page and the Legal & support column
// carries all five published documents.
'use client';
import { useRouter } from 'next/navigation';
import Image from 'next/image';
import { C, PAGE_CONTAINER, FOOTER_BG, FOOTER_HAIRLINE, FOOTER_CHIP, FOOTER_HEADING } from '@/lib/tokens';
import { I } from '@/components/ui/icons';
import { COMPANY_LEGAL_NAME } from '@/lib/company';
import { isCareerHubEnabled } from '@/lib/campus-modules';
import { useModuleFlags } from '@/lib/use-module-flags';
import { useAuth } from '@/lib/auth-context';
import logoUrl from '@/assets/logo.webp';

export function SiteFooter() {
  const router = useRouter();
  const { user } = useAuth();
  const { data: moduleFlags } = useModuleFlags(!!user);
  const careerHubEnabled = isCareerHubEnabled(moduleFlags);

  const socials = [
    { icon: <I.Linkedin size={18} />, label: 'LinkedIn', href: 'https://www.linkedin.com/company/aarvethu' },
    { icon: <I.Twitter size={18} />, label: 'Twitter', href: 'https://twitter.com/aarvethu' },
    { icon: <I.Instagram size={18} />, label: 'Instagram', href: 'https://www.instagram.com/aarvethu?mdxt=bWNwZzZnYm1yZmI1' },
    { icon: <I.Youtube size={18} />, label: 'YouTube', href: 'https://www.youtube.com/@aarvethu' },
  ];

  const columns: { heading: string; links: { label: string; onClick: () => void }[] }[] = [
    {
      heading: 'Platform',
      links: [
        { label: 'Home', onClick: () => router.push('/') },
        { label: 'About', onClick: () => router.push('/about') },
        { label: 'Colleges', onClick: () => router.push('/') },
        { label: 'Learning', onClick: () => router.push('/learning') },
        ...(careerHubEnabled ? [{ label: 'Careers', onClick: () => router.push('/careers') }] : []),
        { label: 'Membership', onClick: () => router.push('/membership') },
        { label: 'Verify a certificate', onClick: () => router.push('/verify') },
        { label: 'How it works', onClick: () => router.push('/how-it-works') },
        { label: 'FAQs', onClick: () => router.push('/faqs') },
        { label: 'Partner With Us', onClick: () => router.push('/partner') },
        { label: 'Founding 100+', onClick: () => router.push('/partner/founding100') },
      ],
    },
    {
      heading: 'Legal & support',
      links: [
        { label: 'Contact & Grievances', onClick: () => router.push('/contact') },
        { label: 'Terms & Conditions', onClick: () => router.push('/terms') },
        { label: 'Privacy Notice', onClick: () => router.push('/privacy') },
        { label: 'Refund Policy', onClick: () => router.push('/refund-policy') },
        { label: 'Fee & Charges', onClick: () => router.push('/fees') },
        { label: 'Service Levels', onClick: () => router.push('/support-sla') },
      ],
    },
  ];

  return (
    <footer className="mt-12 border-t" style={{ background: FOOTER_BG, borderColor: FOOTER_HAIRLINE }}>
      <div className={`${PAGE_CONTAINER} py-12`}>
        <div className="flex flex-col md:flex-row md:items-start md:justify-between gap-10">
          <div className="max-w-xs">
            <div className="flex items-center gap-2">
              <Image
                src={logoUrl}
                alt="AARVETHU"
                width={204}
                height={56}
                className="h-14 w-auto object-contain"
                style={{ filter: 'brightness(0) invert(1)' }}
              />
            </div>
            <p className="text-sm mt-3 leading-relaxed" style={{ color: C.footerdark }}>
              Discover, compare, verify and apply to accredited colleges across
              India on one transparent platform.
            </p>
            <div className="flex items-center gap-3 mt-5">
              {socials.map((s) => (
                <a
                  key={s.label}
                  href={s.href}
                  target="_blank"
                  rel="noopener noreferrer"
                  aria-label={s.label}
                  className="w-11 h-11 rounded-full flex items-center justify-center transition hover:opacity-80"
                  style={{ background: FOOTER_CHIP, color: FOOTER_HEADING }}
                >
                  {s.icon}
                </a>
              ))}
            </div>
          </div>

          <div className="flex flex-wrap gap-12">
            {columns.map((col) => (
              <div key={col.heading} className="flex flex-col gap-2.5">
                <p className="text-xs font-bold uppercase tracking-wide mb-1" style={{ color: FOOTER_HEADING }}>
                  {col.heading}
                </p>
                {col.links.map((l) => (
                  <button
                    key={l.label}
                    onClick={l.onClick}
                    className="inline-flex min-h-11 items-center text-left text-sm transition-colors hover:!text-white"
                    style={{ color: C.footerdark }}
                  >
                    {l.label}
                  </button>
                ))}
              </div>
            ))}
          </div>
        </div>
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2 mt-10 pt-6" style={{ borderTop: `1px solid ${FOOTER_HAIRLINE}` }}>
          <p className="text-xs" style={{ color: '#E2E8F0' }}>
            © {new Date().getFullYear()} AARVETHU. All rights reserved.
          </p>
          <p className="text-xs" style={{ color: '#E2E8F0' }}>
            Product of {COMPANY_LEGAL_NAME}
          </p>
        </div>
      </div>
    </footer>
  );
}
