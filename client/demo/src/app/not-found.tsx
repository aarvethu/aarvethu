import Link from "next/link";
import { ArrowRight, ArrowUpRight } from "lucide-react";

const routes = [
  { index: "01", label: "How AARVETHU works — the short version", href: "/how-it-works" },
  { index: "02", label: "Search colleges from your home screen", href: "/colleges" },
  { index: "03", label: "Tell us which link sent you here", href: "/contact" },
];

export default function NotFound() {
  return (
    <main className="nf-page">
      <div className="nf-frame">
        <header className="nf-top">
          <Link href="/" className="nf-brand">
            aarvethu
          </Link>
          <span className="nf-top-note">College admissions, made clear</span>
        </header>

        <section className="nf-hero" aria-labelledby="nf-title">
          <div className="nf-copy">
            <p className="nf-eyebrow">
              <span className="nf-dot" aria-hidden="true" />
              404 · Page not found
            </p>
            <h1 id="nf-title" className="nf-title">
              This page took a wrong turn.
            </h1>
            <p className="nf-body">
              Nothing was deleted. The link you followed is stale, or the page has moved. Head
              back to your portal or read how AARVETHU works.
            </p>
            <div className="nf-actions">
              <Link href="/student/home" className="nf-cta">
                Back to student home
                <ArrowRight size={18} aria-hidden="true" />
              </Link>
              <p className="nf-hint">Takes you straight to your student portal.</p>
            </div>
          </div>

          <div className="nf-mark" aria-hidden="true">
            <span className="nf-digits">404</span>
            <svg className="nf-turn" viewBox="0 0 260 120" fill="none">
              <path
                d="M250 18c-58 0-92 16-110 46-16 26-40 34-96 32"
                stroke="currentColor"
                strokeWidth="1.5"
                strokeDasharray="5 7"
                strokeLinecap="round"
              />
              <path
                d="M62 78 40 96l24 14"
                stroke="currentColor"
                strokeWidth="1.5"
                strokeLinecap="round"
                strokeLinejoin="round"
              />
            </svg>
          </div>
        </section>

        <section className="nf-more" aria-labelledby="nf-more-title">
          <h2 id="nf-more-title" className="nf-more-title">
            Other ways forward
          </h2>
          <ul className="nf-list">
            {routes.map((route) => (
              <li key={route.href}>
                <Link href={route.href} className="nf-link">
                  <span className="nf-index">{route.index}</span>
                  <span className="nf-link-label">{route.label}</span>
                  <ArrowUpRight size={18} aria-hidden="true" className="nf-link-icon" />
                </Link>
              </li>
            ))}
          </ul>
        </section>

        <footer className="nf-foot">
          <span>AARVETHU</span>
          <span>Free guidance for Tamil Nadu college admissions</span>
        </footer>
      </div>
    </main>
  );
}
