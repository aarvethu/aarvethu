// About page — home-page standard §6.1d. Feature groups as icon-chip cards, a
// "Why AARVETHU is different" trust section, and a closing CTA band. Ported
// from reference AboutPage() (aarvethu-app-v8.html:578–585).
'use client';
import { useRouter } from 'next/navigation';
import { T, C } from '@/lib/tokens';
import { Card, Btn, DemoTag } from '@/components/ui';
import { I } from '@/components/ui/icons';
import { StudentBadge } from '@/components/ui/student-feedback';
import { LuminaPageShell } from '@/components/ui/student-page-shell';

const FEATURE_GROUPS: { heading: string; icon: React.ReactNode; items: string[] }[] = [
  {
    heading: 'For students',
    icon: <I.GraduationCap size={18} />,
    items: [
      'College discovery & search',
      'Side-by-side comparison',
      'Guided application with autosave',
      'Application status tracking',
      'Demo payment & receipts',
      'AARVETHU Assistant chat support',
    ],
  },
  {
    heading: 'For colleges',
    icon: <I.Building size={18} />,
    items: [
      'Self-service institution onboarding',
      'Course, fee, seat & placement management',
      'Application review & correction workflow',
      'Student query & correction workflow',
      'Profile completeness tracking toward verification',
    ],
  },
  {
    heading: 'Trust & verification',
    icon: <I.ShieldCheck size={18} />,
    items: [
      'Seat status always labeled — live, recently verified, or information only',
      'AARVETHU Score — transparent, never sold',
      'Sponsored listings are always labeled and disclosed; they may appear first as paid placements. The AARVETHU Score is never for sale',
      'Student mobile numbers masked from colleges',
      'Private, access-controlled student data',
    ],
  },
];

export default function AboutPage() {
  const router = useRouter();

  return (
    <LuminaPageShell maxWidth="page" dock={false} className="space-y-12">
        {/* Page header — enterprise style */}
        <header className="max-w-3xl">
          <p className="text-xs font-bold uppercase tracking-widest" style={{ color: T.trust }}>
            About AARVETHU
          </p>
          <h1 className="mt-2 text-3xl md:text-4xl font-black tracking-tight" style={{ color: T.ink }}>
            A trusted admissions marketplace for students and colleges.
          </h1>
          <p className="mt-3 text-sm md:text-base leading-relaxed" style={{ color: T.body }}>
            Discover, compare, verify and apply to accredited colleges across India — with
            transparent data and a rule that sponsored listings never outrank honest results.
          </p>
        </header>

        {FEATURE_GROUPS.map((g) => (
          <section key={g.heading}>
            <h2 className="text-lg font-bold mb-4 flex items-center gap-2" style={{ color: T.ink }}>
              <span className="w-8 h-8 rounded-lg flex items-center justify-center" style={{ background: `${T.trust}14`, color: T.trust }}>
                {g.icon}
              </span>
              {g.heading}
            </h2>
            <div className="grid sm:grid-cols-2 gap-2">
              {g.items.map((it) => (
                <Card key={it} className="p-3 flex items-center gap-2">
                  <I.Check size={14} color={T.growth} />
                  <span className="text-xs" style={{ color: T.body }}>{it}</span>
                </Card>
              ))}
            </div>
          </section>
        ))}

        <Card className="p-6 md:p-8">
          <div className="flex items-center justify-between gap-3 flex-wrap">
            <h2 className="text-lg font-bold" style={{ color: T.ink }}>
              Why AARVETHU is different
            </h2>
            <DemoTag />
          </div>
          <p className="text-sm mt-3 leading-relaxed" style={{ color: T.body }}>
            Most listing sites are funded by whichever college pays the most. AARVETHU&apos;s rule is
            structural: sponsored placements are always labeled and disclosed, and may appear first
            as paid placements; they never affect the AARVETHU Score. The AARVETHU Score is a
            transparent, never-sold measure. Student data is private and access-controlled. It&apos;s
            how a trusted admissions marketplace should work.
          </p>
          <div className="flex flex-wrap gap-2 mt-4">
            {['Discover', 'Compare', 'Verify', 'Apply', 'Track'].map((s) => (
              <StudentBadge key={s} variant="success">
                {s}
              </StudentBadge>
            ))}
          </div>
          <div className="mt-6">
            <Btn tone="trust" onClick={() => router.push('/')}>
              Explore AARVETHU
            </Btn>
          </div>
        </Card>

        {/* CTA band — home-page style */}
        <section>
          <div
            className="rounded-3xl p-8 md:p-12 text-center text-white"
            style={{ background: `linear-gradient(120deg, ${T.trust}, #1D36BE)` }}
          >
            <h2 className="text-2xl md:text-3xl font-extrabold">Start your college journey today</h2>
            <p className="mt-2 text-white/85 text-sm md:text-base">
              Search verified colleges, compare outcomes and apply in one trusted place.
            </p>
            <Btn tone="trust" className="mt-6" onClick={() => router.push('/search')}>
              Explore Colleges →
            </Btn>
          </div>
        </section>
    </LuminaPageShell>
  );
}
