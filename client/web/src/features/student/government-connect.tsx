// features/student/government-connect.tsx — 11 verified .gov.in destinations
// (ADR-0003), seeded from NILA_500.xlsx Sources by migration 137.
'use client';
import { useQuery } from '@tanstack/react-query';
import { LuminaPageShell } from '@/components/ui/student-page-shell';
import { StudentCard } from '@/components/ui/student-card';
import { EmptyState } from '@/components/ui';
import { T, C } from '@/lib/tokens';
import { api } from '@/lib/api-client';
import { useAuth } from '@/lib/auth-context';
import { I } from '@/components/ui/icons';

interface GovernmentLink {
  reference: string;
  label: string;
  url: string;
  purpose: string;
}

export function GovernmentConnect() {
  const { user } = useAuth();
  const { data, isLoading, error } = useQuery({
    queryKey: ['student-government-connect'],
    queryFn: () => api<{ links: GovernmentLink[] }>('/student/government-connect'),
    enabled: Boolean(user),
  });
  const links = data?.links ?? [];

  return (
    <LuminaPageShell className="space-y-4">
      <StudentCard className="p-6 space-y-4">
        <div>
          <p className="text-[11px] font-bold uppercase tracking-wide" style={{ color: C.muted }}>Second Dashboard</p>
          <h1 className="text-2xl font-semibold" style={{ color: T.trust }}>Government Connect</h1>
          <p className="text-sm mt-1" style={{ color: C.body }}>
            Verified official destinations only. AARVETHU never collects payments or documents on these portals.
          </p>
        </div>
        {isLoading ? (
          <p className="text-sm" style={{ color: C.body }}>Loading verified links…</p>
        ) : error ? (
          <EmptyState title="Links unavailable" description="Sign in as a student and try again." />
        ) : links.length === 0 ? (
          <EmptyState title="No verified links" description="Verified .gov.in links appear here once seeded." />
        ) : (
          <ul className="grid gap-3 sm:grid-cols-2">
            {links.slice(0, 11).map((l) => (
              <li key={l.reference} className="rounded-2xl border p-4" style={{ borderColor: C.border }}>
                <div className="flex items-center justify-between gap-2">
                  <p className="text-sm font-semibold" style={{ color: T.ink }}>{l.label}</p>
                  <I.ExternalLink size={14} color={C.faint} />
                </div>
                <p className="text-[11px] mt-1" style={{ color: C.body }}>{l.purpose}</p>
                <a
                  href={l.url}
                  target="_blank"
                  rel="noopener noreferrer nofollow"
                  className="text-[11px] underline break-all mt-2 inline-block"
                  style={{ color: T.trust }}
                >
                  {l.url}
                </a>
              </li>
            ))}
          </ul>
        )}
      </StudentCard>
    </LuminaPageShell>
  );
}
