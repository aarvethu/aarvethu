// features/admin/login-attempts-panel.tsx — unregistered college/guide login
// attempts (user-directed 2026-10-11). Read-only, deduplicated feed captured
// silently by the identity email-existence probe. Support reads only the
// college slice (server-enforced); admin reads both.
'use client';
import { useState } from 'react';
import { Card, Btn } from '@/components/ui';
import { StudentBadge } from '@/components/ui/student-feedback';
import { T, C } from '@/lib/tokens';
import { useLoginAttempts } from './hooks';
import { useAuth } from '@/lib/auth-context';

function when(iso: string): string {
  if (!iso) return '—';
  const d = new Date(iso);
  return isNaN(d.getTime()) ? '—' : d.toLocaleString();
}

export function LoginAttemptsPanel() {
  const { user } = useAuth();
  const isAdmin = user?.role === 'admin';
  const [role, setRole] = useState<'college' | 'guide'>('college');
  const { data, isLoading } = useLoginAttempts(role);
  const attempts = data?.attempts ?? [];

  return (
    <div className="space-y-4">
      <div className="flex items-center gap-2">
        <p className="text-sm font-bold">Unregistered login attempts</p>
        <StudentBadge variant="info">{attempts.length}</StudentBadge>
        <div className="flex-1" />
        {(['college', 'guide'] as const).map((r) => (
          <Btn
            key={r}
            variant={role === r ? 'solid' : 'outline'}
            tone={role === r ? 'trust' : 'trust'}
            className="!text-xs !py-1.5 capitalize"
            disabled={r === 'guide' && !isAdmin}
            onClick={() => setRole(r)}
          >
            {r}s
          </Btn>
        ))}
      </div>

      {isLoading ? (
        <p className="text-sm" style={{ color: C.faint }}>Loading…</p>
      ) : attempts.length === 0 ? (
        <Card className="p-6 text-center text-sm" style={{ color: C.faint }}>
          No {role} login attempts on record.
        </Card>
      ) : (
        <div className="space-y-2">
          {attempts.map((a) => (
            <Card key={a.id} className="p-3 flex items-center justify-between flex-wrap gap-2">
              <div>
                <p className="text-sm font-semibold">{a.email}</p>
                <p className="text-[11px]" style={{ color: C.body }}>
                  {a.attempted_role} · {a.attempt_count} attempt{a.attempt_count > 1 ? 's' : ''} · last {when(a.last_seen_at)}
                </p>
              </div>
              {a.converted
                ? <StudentBadge variant="success">Registered</StudentBadge>
                : <StudentBadge variant="warning">Not registered</StudentBadge>}
            </Card>
          ))}
        </div>
      )}
    </div>
  );
}
