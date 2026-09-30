// features/admin/growth-panel.tsx — Super-Admin Growth engine console
// (user-directed 2026-09-28). Levels and metrics are rows in system.growth_*
// (migration 064): the admin rearranges the furniture, the code keeps the walls
// (2–6 levels, ascending thresholds, one band per level, registry-only sources).
'use client';
import { useEffect, useState } from 'react';
import type { ReactNode } from 'react';
import { Btn, Card, Field, TInput, InfoButton } from '@/components/ui';
import { I } from '@/components/ui/icons';
import { StudentBadge, StudentInlineError, StudentSkeleton } from '@/components/ui/student-feedback';
import { useToast } from '@/lib/toast-context';
import { ADMIN_HELP } from './help-content';
import {
  GrowthLevel, GrowthMetric,
  useGrowthLevels, useGrowthMetrics, useSaveGrowthLevels, useSaveGrowthMetrics,
} from './hooks';

function Num({ label, value, onChange, info }: { label: string; value: number; onChange: (n: number) => void; info?: ReactNode }) {
  return (
    <Field label={label} info={info}>
      <TInput type="number" value={String(value)} onChange={(e) => onChange(Number(e.target.value) || 0)} />
    </Field>
  );
}

// BenefitsEditor edits one tier's benefit list: chips with a remove control plus
// an inline input (Enter also adds). Client mirror of the server limits only —
// the API is authoritative (≤8 entries, ≤160 chars, no blanks/duplicates).
const MAX_BENEFITS = 8;

function BenefitsEditor({ value, onChange, info }: { value: string[]; onChange: (b: string[]) => void; info?: ReactNode }) {
  const [draft, setDraft] = useState('');
  const benefits = value ?? [];

  function add() {
    const text = draft.trim();
    if (!text || benefits.length >= MAX_BENEFITS) return;
    if (benefits.some((b) => b.toLowerCase() === text.toLowerCase())) {
      setDraft('');
      return;
    }
    onChange([...benefits, text]);
    setDraft('');
  }
  function remove(i: number) {
    onChange(benefits.filter((_, idx) => idx !== i));
  }

  return (
    <div className="md:col-span-3">
      <Field label="Benefits" info={info}>
        <div className="space-y-2">
          <div className="flex flex-wrap gap-2">
            {benefits.length === 0 && (
              <span className="text-xs text-lumina-muted-foreground">No benefits configured yet.</span>
            )}
            {benefits.map((b, bi) => (
              <span
                key={`${b}-${bi}`}
                className="inline-flex items-center gap-1 rounded-full bg-lumina-muted px-3 py-1 text-xs font-medium text-lumina-foreground"
              >
                {b}
                <button
                  type="button"
                  aria-label={`Remove ${b}`}
                  className="text-lumina-muted-foreground transition-colors hover:text-red-600"
                  onClick={() => remove(bi)}
                >
                  <I.X size={12} />
                </button>
              </span>
            ))}
          </div>
          <div className="flex gap-2">
            <TInput
              value={draft}
              maxLength={160}
              placeholder="Add a benefit and press Enter"
              onChange={(e) => setDraft(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter') {
                  e.preventDefault();
                  add();
                }
              }}
            />
            <Btn tone="trust" variant="outline" className="!text-xs" onClick={add} disabled={benefits.length >= MAX_BENEFITS || !draft.trim()}>
              Add benefit
            </Btn>
          </div>
          <p className="text-[11px] text-lumina-muted-foreground">{benefits.length}/{MAX_BENEFITS} · rendered as chips on the college Growth tab.</p>
        </div>
      </Field>
    </div>
  );
}

export function GrowthPanel() {
  const { notify } = useToast();
  const { data: levelsData, isLoading: levelsLoading } = useGrowthLevels();
  const { data: metricsData, isLoading: metricsLoading } = useGrowthMetrics();
  const saveLevels = useSaveGrowthLevels();
  const saveMetrics = useSaveGrowthMetrics();

  const [levels, setLevels] = useState<GrowthLevel[]>([]);
  const [metrics, setMetrics] = useState<GrowthMetric[]>([]);

  useEffect(() => { if (levelsData?.levels) setLevels(levelsData.levels); }, [levelsData]);
  useEffect(() => { if (metricsData?.metrics) setMetrics(metricsData.metrics); }, [metricsData]);

  const activeLevels = levels.filter((l) => l.active);
  const sources = metricsData?.sources ?? [];

  function patchLevel(i: number, patch: Partial<GrowthLevel>) {
    setLevels(levels.map((l, idx) => (idx === i ? { ...l, ...patch } : l)));
  }
  function addLevel() {
    if (levels.length >= 6) return notify('A maximum of 6 levels is allowed.');
    const last = levels[levels.length - 1];
    setLevels([...levels, {
      id: '', level: 0, key: `level${levels.length + 1}`, name: 'New level',
      min_threshold: last ? last.min_threshold + 1 : 0, credits: 0, price_inr: 0,
      benefits: [], active: true, sort_order: levels.length + 1,
    }]);
  }
  function removeLevel(i: number) {
    if (levels.length <= 2) return notify('At least 2 levels are required.');
    setLevels(levels.filter((_, idx) => idx !== i));
  }
  function move(i: number, dir: -1 | 1) {
    const j = i + dir;
    if (j < 0 || j >= levels.length) return;
    const next = [...levels];
    [next[i], next[j]] = [next[j], next[i]];
    setLevels(next);
  }

  function patchMetric(i: number, patch: Partial<GrowthMetric>) {
    setMetrics(metrics.map((m, idx) => (idx === i ? { ...m, ...patch } : m)));
  }
  function setBand(i: number, level: number, min: number) {
    const m = metrics[i];
    const bands = activeLevels.map((l) => {
      const existing = m.bands.find((b) => b.level === l.level);
      return { level: l.level, min: l.level === level ? min : (existing?.min ?? l.min_threshold), label: existing?.label ?? String(existing?.min ?? l.min_threshold) };
    });
    patchMetric(i, { bands });
  }
  function addMetric() {
    setMetrics([...metrics, {
      id: '', key: `metric${metrics.length + 1}`, label: 'New metric', hint: '',
      source_key: sources[0]?.key ?? 'confirmed_admissions', gate: false, unit: 'count',
      bands: activeLevels.map((l) => ({ level: l.level, min: l.min_threshold, label: String(l.min_threshold) })),
      active: true, sort_order: metrics.length + 1,
    }]);
  }

  async function onSave() {
    try {
      await saveLevels.mutateAsync(levels.map((l, i) => ({ ...l, active: true, sort_order: i + 1 })));
      await saveMetrics.mutateAsync(metrics.filter((m) => m.active).map((m, i) => ({ ...m, sort_order: i + 1 })));
      notify('Growth engine saved.');
    } catch (e) {
      notify(e instanceof Error ? e.message : 'Could not save.');
    }
  }

  if (levelsLoading || metricsLoading) return <StudentSkeleton className="h-64 rounded-2xl" />;

  return (
    <div className="space-y-5">
      <Card className="space-y-4 p-5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <div className="flex items-center gap-1">
              <p className="text-base font-bold text-lumina-foreground">Growth levels</p>
              <InfoButton entry={ADMIN_HELP['growth.levels']} />
            </div>
            <p className="text-xs text-lumina-muted-foreground">2–6 admissions-gated tiers. Reaching a threshold auto-grants its credits.</p>
          </div>
          <Btn tone="trust" variant="outline" className="!text-xs" onClick={addLevel}>Add level</Btn>
        </div>
        <div className="space-y-3">
          {levels.map((l, i) => (
            <div key={i} className="rounded-2xl border border-lumina-border p-4">
              <div className="mb-3 flex items-center gap-2">
                <StudentBadge variant="info">Level {i + 1}</StudentBadge>
                <div className="ml-auto flex gap-1">
                  <button type="button" aria-label="Move up" className="rounded-lg border p-1.5" onClick={() => move(i, -1)}><I.ArrowL size={14} /></button>
                  <button type="button" aria-label="Move down" className="rounded-lg border p-1.5" onClick={() => move(i, 1)}><I.ArrowR size={14} /></button>
                  <button type="button" aria-label="Remove" className="rounded-lg border p-1.5 text-red-600" onClick={() => removeLevel(i)}><I.Trash2 size={14} /></button>
                </div>
              </div>
              <div className="grid gap-3 md:grid-cols-3">
                <Field label="Name" info={<InfoButton entry={ADMIN_HELP['growth.level.name']} />}><TInput value={l.name} onChange={(e) => patchLevel(i, { name: e.target.value })} /></Field>
                <Field label="Key" info={<InfoButton entry={ADMIN_HELP['growth.level.key']} />}><TInput value={l.key} onChange={(e) => patchLevel(i, { key: e.target.value })} /></Field>
                <Num label="Min admissions" value={l.min_threshold} onChange={(n) => patchLevel(i, { min_threshold: n })} info={<InfoButton entry={ADMIN_HELP['growth.level.min_threshold']} />} />
                <Num label="Credits grant" value={l.credits} onChange={(n) => patchLevel(i, { credits: n })} info={<InfoButton entry={ADMIN_HELP['growth.level.credits']} />} />
                <Num label="Skip price (₹)" value={l.price_inr} onChange={(n) => patchLevel(i, { price_inr: n })} info={<InfoButton entry={ADMIN_HELP['growth.level.price_inr']} />} />
                <BenefitsEditor
                  value={l.benefits ?? []}
                  onChange={(benefits) => patchLevel(i, { benefits })}
                  info={<InfoButton entry={ADMIN_HELP['growth.level.benefits']} />}
                />
              </div>
            </div>
          ))}
        </div>
        {saveLevels.error && <StudentInlineError>{saveLevels.error.message}</StudentInlineError>}
      </Card>

      <Card className="space-y-4 p-5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <div className="flex items-center gap-1">
              <p className="text-base font-bold text-lumina-foreground">Metrics</p>
              <InfoButton entry={ADMIN_HELP['growth.metrics']} />
            </div>
            <p className="text-xs text-lumina-muted-foreground">Each row wires to a code data source and sets a threshold per level.</p>
          </div>
          <Btn tone="trust" variant="outline" className="!text-xs" onClick={addMetric}>Add metric</Btn>
        </div>
        <div className="space-y-3">
          {metrics.map((m, i) => (
            <div key={i} className="rounded-2xl border border-lumina-border p-4">
              <div className="mb-3 flex items-center gap-2">
                <StudentBadge variant={m.gate ? 'warning' : 'info'}>{m.gate ? 'Gate' : 'Metric'}</StudentBadge>
                <label className="flex items-center gap-1 text-xs text-lumina-muted-foreground">
                  <input type="checkbox" checked={m.gate} onChange={(e) => patchMetric(i, { gate: e.target.checked })} /> gate
                  <InfoButton entry={ADMIN_HELP['growth.metric.gate']} />
                </label>
                <button type="button" aria-label="Remove" className="ml-auto rounded-lg border p-1.5 text-red-600"
                  onClick={() => setMetrics(metrics.filter((_, idx) => idx !== i))}><I.Trash2 size={14} /></button>
              </div>
              <div className="grid gap-3 md:grid-cols-3">
                <Field label="Label" info={<InfoButton entry={ADMIN_HELP['growth.metric.label']} />}><TInput value={m.label} onChange={(e) => patchMetric(i, { label: e.target.value })} /></Field>
                <Field label="Data source" info={<InfoButton entry={ADMIN_HELP['growth.metric.source_key']} />}>
                  <select className="w-full rounded-xl border border-lumina-border bg-white px-3 py-2 text-sm"
                    value={m.source_key} onChange={(e) => patchMetric(i, { source_key: e.target.value })}>
                    {sources.map((s) => <option key={s.key} value={s.key}>{s.name}</option>)}
                  </select>
                </Field>
                <Field label="Hint" info={<InfoButton entry={ADMIN_HELP['growth.metric.hint']} />}><TInput value={m.hint} onChange={(e) => patchMetric(i, { hint: e.target.value })} /></Field>
              </div>
              <div className="mt-3 grid gap-3 md:grid-cols-4">
                {activeLevels.map((l) => (
                  <Num key={l.level} label={`${l.name} threshold`}
                    value={m.bands.find((b) => b.level === l.level)?.min ?? 0}
                    onChange={(n) => setBand(i, l.level, n)}
                    info={<InfoButton entry={ADMIN_HELP['growth.metric.threshold']} />} />
                ))}
              </div>
            </div>
          ))}
        </div>
        {saveMetrics.error && <StudentInlineError>{saveMetrics.error.message}</StudentInlineError>}
      </Card>

      <div className="flex items-center justify-end gap-2">
        <InfoButton entry={ADMIN_HELP['growth.save']} />
        <Btn tone="trust" onClick={onSave} disabled={saveLevels.isPending || saveMetrics.isPending}>
          {saveLevels.isPending || saveMetrics.isPending ? 'Saving…' : 'Save growth engine'}
        </Btn>
      </div>
    </div>
  );
}
