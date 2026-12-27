import type { Metadata } from "next";
import Link from "next/link";

export const metadata: Metadata = {
  title: "Prototype map — Aarvethu",
  description: "Map of the portals and screens in this Aarvethu prototype.",
  robots: { index: false },
};

const PORTALS = [
  {
    title: "Student portal",
    base: "/student",
    links: [
      ["Home", "/student/home"],
      ["Applications", "/student/applications"],
      ["Guidance", "/student/guidance"],
      ["My campus", "/student/my-campus"],
      ["Profile", "/student/profile"],
      ["Refunds", "/student/refunds"],
      ["Support", "/student/support"],
      ["Ask NILA", "/student/nila"],
    ],
  },
  {
    title: "Student Guide portal",
    base: "/guide",
    links: [
      ["Today", "/guide/home"],
      ["Tasks", "/guide/tasks"],
      ["Leads", "/guide/leads"],
      ["Students", "/guide/crm"],
      ["Wallet", "/guide/wallet"],
      ["Earnings", "/guide/earnings"],
      ["Verification", "/guide/verification"],
      ["Profile", "/guide/profile"],
    ],
  },
  {
    title: "Support Admin portal",
    base: "/support",
    links: [
      ["Inbox", "/support/inbox"],
      ["Tickets", "/support/tickets"],
      ["SLA", "/support/sla"],
      ["Partner requests", "/support/partner-requests"],
      ["Refunds", "/support/refunds"],
      ["External admissions", "/support/external-admissions"],
    ],
  },
  {
    title: "Super Admin portal",
    base: "/admin",
    links: [
      ["Control plane", "/admin/overview"],
      ["Analytics", "/admin/analytics"],
      ["Colleges", "/admin/colleges"],
      ["Applications", "/admin/applications"],
      ["Payments", "/admin/payments"],
      ["Growth engine", "/admin/growth"],
      ["Trust rules", "/admin/trust"],
      ["Audit log", "/admin/audit-log"],
    ],
  },
];

export default function PrototypeMapPage() {
  return (
    <main className="mx-auto max-w-5xl px-4 py-10 sm:px-6 lg:px-8">
      <h1 className="font-display text-3xl font-bold">Prototype map</h1>
      <p className="mt-2 text-sm text-foreground">
        Every portal and screen in this Next.js build. Use the role switcher in the top bar to move between roles.
      </p>
      <div className="mt-8 grid gap-8 sm:grid-cols-2">
        {PORTALS.map((p) => (
          <section key={p.base}>
            <h2 className="font-display text-xl font-semibold">{p.title}</h2>
            <ul className="mt-3 grid grid-cols-2 gap-2 text-sm">
              {p.links.map(([label, href]) => (
                <li key={href}>
                  <Link href={href} className="text-primary underline-offset-2 hover:underline">
                    {label}
                  </Link>
                </li>
              ))}
            </ul>
          </section>
        ))}
      </div>
      <section className="mt-10">
        <h2 className="font-display text-xl font-semibold">Public</h2>
        <ul className="mt-3 grid grid-cols-2 gap-2 text-sm sm:grid-cols-4">
          <li><Link href="/" className="text-primary underline-offset-2 hover:underline">Home</Link></li>
        </ul>
      </section>
    </main>
  );
}
