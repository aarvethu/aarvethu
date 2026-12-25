// features/admin/module-releases-panel.tsx — Super Admin "Feature controls"
// (ADM-RELEASE-FLAG, migration 140). Toggles Second Dashboard modules and the
// sandboxed learning catalogue; every change is server-audited.
'use client';
import { useState } from 'react';
import { StudentCard } from '@/components/ui/student-card';
import { Btn, TInput } from '@/components/ui';
import { StudentSkeleton } from '@/components/ui/student-feedback';
import { T, C } from '@/lib/tokens';
import { apiErrorMessage } from '@/lib/api-client';
import { CAMPUS_MODULES, LEARNING_CATALOGUE_MODULE_KEY } from '@/lib/campus-modules';
import {
  useAdminModuleReleases,
  useToggleModuleRelease,
  type AdminModuleRelease,
} from './hooks';

interface ModuleCopy {
  label: string;
  description: string;
  readiness: 'live' | 'coming_soon';
}

const COPY: Record<string, ModuleCopy> = {
  ...Object.fromEntries(
    CAMPUS_MODULES.map((m) => [
      m.key,
      { label: m.label, description: m.description, readiness: m.readiness },
    ]),
  ),
  [LEARNING_CATALOGUE_MODULE_KEY]: {
    label: 'Learning catalogue',
    description: 'The /learning partner catalogue page. Kept off while its partner data is sandboxed.',
    readiness: 'coming_soon',
  },
};

function ReleaseRow({ module }: { module: AdminModuleRelease }) {
  const toggle = useToggleModuleRelease();
  const [reason, setReason] = useState('');
  const [error, setError] = useState('');
  const copy = COPY[module.key] ?? {
    label: module.key,
    description: 'Module release flag.',
    readiness: 'coming_soon' as const,
  };

  const onToggle = async () => {
    setError('');
    try {
      await toggle.mutateAsync({ key: module.key, enabled: !module.enabled, reason });
      setReason('');
    } catch (e) {
      setError(apiErrorMessage(e, 'Could not update this module.'));
    }
  };

  return (
    <div
      className="space-y-3 rounded-2xl border p-4"
      style={{ borderColor: C.border }}
    >
      <div className="flex flex-col gap-2 sm:flex-row sm:items-start sm:justify-between">
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-2">
            <p className="text-sm font-semibold" style={{ color: T.trust }}>
              {copy.label}
            </p>
            <span
              className="rounded-full px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wide"
              style={{
                backgroundColor: module.enabled ? C.bubble : C.border,
                color: module.enabled ? T.trust : C.muted,
              }}
            >
              {module.enabled ? 'Enabled' : 'Disabled'}
            </span>
            <span className="text-[10px] uppercase tracking-wide" style={{ color: C.faint }}>
              {copy.readiness === 'live' ? 'Live' : 'Coming soon'}
            </span>
          </div>
          <p className="mt-1 break-words text-[11px]" style={{ color: C.faint }}>
            {copy.description}
          </p>
          <p className="mt-1 font-mono text-[11px]" style={{ color: C.muted }}>
            {module.key}
          </p>
        </div>
      </div>

      <div className="grid gap-2 sm:grid-cols-[1fr_auto] sm:items-center">
        <TInput
          size="sm"
          value={reason}
          maxLength={500}
          placeholder="Reason (optional)"
          aria-label={`Reason for ${copy.label}`}
          onChange={(e) => setReason(e.target.value)}
        />
        <Btn
          tone={module.enabled ? 'danger' : 'action'}
          disabled={toggle.isPending}
          onClick={onToggle}
        >
          {toggle.isPending
            ? 'Saving...'
            : module.enabled
              ? 'Disable module'
              : 'Enable module'}
        </Btn>
      </div>
      {module.reason && (
        <p className="text-[11px]" style={{ color: C.body }}>
          Last note: {module.reason}
          {module.updated_by_email ? ` - ${module.updated_by_email}` : ''}
        </p>
      )}
      {error && (
        <p
          role="alert"
          className="rounded-xl border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-700"
        >
          {error}
        </p>
      )}
    </div>
  );
}

export function ModuleReleasesPanel({ enabled = true }: { enabled?: boolean }) {
  const { data, isLoading, isError, error, refetch } = useAdminModuleReleases(enabled);

  if (isLoading) return <StudentSkeleton />;

  return (
    <StudentCard className="space-y-4 p-5">
      <div>
        <h2 className="text-2xl font-semibold" style={{ color: T.trust }}>
          Feature controls
        </h2>
        <p className="mt-1 text-sm" style={{ color: C.body }}>
          Turn tested modules on or off. Changes apply immediately and are written to the audit log.
        </p>
      </div>

      {isError && (
        <div className="flex flex-col gap-3 rounded-2xl border border-red-200 bg-red-50 p-4 text-red-700 sm:flex-row sm:items-center sm:justify-between">
          <p className="text-sm">
            {apiErrorMessage(error, 'Could not load module controls.')}
          </p>
          <Btn variant="outline" tone="trust" onClick={() => refetch()}>
            Retry
          </Btn>
        </div>
      )}

      {!isError && data && data.modules.length === 0 && (
        <p className="rounded-2xl border p-4 text-sm" style={{ borderColor: C.border, color: C.body }}>
          No modules are configured yet.
        </p>
      )}

      {!isError && data && data.modules.length > 0 && (
        <div className="space-y-3">
          {data.modules.map((m) => (
            <ReleaseRow key={m.key} module={m} />
          ))}
        </div>
      )}
    </StudentCard>
  );
}
