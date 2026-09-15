// site-footer.tsx — full-width footer rendered on public routes (/, /about,
// /terms, /refund-policy, /partner, /partner/founding100). Never on console
// routes or /login.
// Redesigned for the §6.1c home ditto: logo + tagline, link columns (About /
// Terms / Refund Policy / Founding 100+ / Contact), and 4 social brand icons
// linking to external brand URLs (target=_blank rel=noopener). The partner link
// is relabelled "Founding 100+" and routed to /partner/founding100 (§6.1f).
'use client';
import { useRouter } from 'next/navigation';
import Image from 'next/image';
import { T, C } from '@/lib/tokens';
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

  const links = [
    { label: 'About', onClick: () => router.push('/about') },
    { label: 'Terms', onClick: () => router.push('/terms') },
    { label: 'Refund Policy', onClick: () => router.push('/refund-policy') },
    { label: 'Founding 100+', onClick: () => router.push('/partner/founding100') },
    {
      label: 'Contact',
      onClick: () => {
        window.location.href = 'mailto:support.gardengreens.official@gmail.com';
      },
    },
  ];

  return (
    <footer className="mt-12 border-t" style={{ background: T.surface, borderColor: T.border }}>
      <div className="max-w-6xl mx-auto px-4 sm:px-5 lg:px-6 py-12">
        <div className="flex flex-col md:flex-row md:items-start md:justify-between gap-10">
          <div className="max-w-xs">
            <div className="flex items-center gap-2">
              <Image
                src={logoUrl}
                alt="AARVETHU"
                width={193}
                height={44}
                className="h-11 w-auto object-contain"
              />
            </div>
            <p className="text-sm mt-3 leading-relaxed" style={{ color: C.body }}>
              One trusted platform for your entire college journey — discover,
              compare, verify and apply with confidence.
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

          <div className="flex flex-col gap-2.5">
            <p className="text-xs font-bold uppercase tracking-wide mb-1" style={{ color: C.faint }}>
              Company
            </p>
            {links.map((l) => (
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
        </div>
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2 mt-10 pt-6" style={{ borderTop: `1px solid ${C.border}` }}>
          <p className="text-xs" style={{ color: C.faint }}>
            © {new Date().getFullYear()} AARVETHU. All rights reserved.
          </p>
          <p className="text-xs" style={{ color: C.faint }}>
            Operated by Garden Greens Private Limited
          </p>
        </div>
      </div>
    </footer>
  );
}
