// site-footer.tsx — full-width footer rendered on every non-console, non-login
// route (user-directed clarification, §6.1ar — the former PUBLIC_ROUTES allowlist
// omitted /colleges/*, so public SEO profiles rendered a header with no footer).
// Rebuilt on the shared PAGE_CONTAINER and its link IA now mirrors the logged-out
// TopBar (Home / About / Colleges / Terms / Refund Policy / Founding 100+ /
// Contact) so nav and footer stop disagreeing. Socials + legal row unchanged.
'use client';
import { useRouter } from 'next/navigation';
import Image from 'next/image';
import { T, C, PAGE_CONTAINER } from '@/lib/tokens';
import { I } from '@/components/ui/icons';
import logoUrl from '@/assets/logo.webp';

export function SiteFooter() {
  const router = useRouter();

  const socials = [
    { icon: <I.Linkedin size={18} />, label: 'LinkedIn', href: 'https://www.linkedin.com/company/aarvethu' },
    { icon: <I.Twitter size={18} />, label: 'Twitter', href: 'https://twitter.com/aarvethu' },
    { icon: <I.Instagram size={18} />, label: 'Instagram', href: 'https://www.instagram.com/aarvethu' },
    { icon: <I.Youtube size={18} />, label: 'YouTube', href: 'https://www.youtube.com/@aarvethu' },
  ];

  const columns: { heading: string; links: { label: string; onClick: () => void }[] }[] = [
    {
      heading: 'Platform',
      links: [
        { label: 'Home', onClick: () => router.push('/') },
        { label: 'About', onClick: () => router.push('/about') },
        { label: 'Colleges', onClick: () => router.push('/') },
        { label: 'Founding 100+', onClick: () => router.push('/partner/founding100') },
      ],
    },
    {
      heading: 'Legal & support',
      links: [
        { label: 'Terms', onClick: () => router.push('/terms') },
        { label: 'Refund Policy', onClick: () => router.push('/refund-policy') },
        {
          label: 'Contact',
          onClick: () => {
            window.location.href = 'mailto:support.gardengreens.official@gmail.com';
          },
        },
      ],
    },
  ];

  return (
    <footer className="mt-12 border-t" style={{ background: T.surface, borderColor: T.border }}>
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
              />
            </div>
            <p className="text-sm mt-3 leading-relaxed" style={{ color: C.body }}>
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
                  className="w-9 h-9 rounded-full flex items-center justify-center transition hover:opacity-80"
                  style={{ background: `${T.trust}14`, color: T.trust }}
                >
                  {s.icon}
                </a>
              ))}
            </div>
          </div>

          <div className="flex flex-wrap gap-12">
            {columns.map((col) => (
              <div key={col.heading} className="flex flex-col gap-2.5">
                <p className="text-xs font-bold uppercase tracking-wide mb-1" style={{ color: C.faint }}>
                  {col.heading}
                </p>
                {col.links.map((l) => (
                  <button
                    key={l.label}
                    onClick={l.onClick}
                    className="text-sm text-left hover:opacity-80"
                    style={{ color: C.body }}
                  >
                    {l.label}
                  </button>
                ))}
              </div>
            ))}
          </div>
        </div>
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2 mt-10 pt-6" style={{ borderTop: `1px solid ${C.border}` }}>
          <p className="text-xs" style={{ color: C.faint }}>
            © {new Date().getFullYear()} AARVETHU. All rights reserved.
          </p>
          <p className="text-xs" style={{ color: C.faint }}>
            Product of Garden Greens Private Limited
          </p>
        </div>
      </div>
    </footer>
  );
}
