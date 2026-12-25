// dashboard-stats.test.ts — Guide Dashboard cards must be server-backed credits, no free-leads allowance.
// Run with: node --test src/features/guide/dashboard-stats.test.ts
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { guideDashboardStats } from './dashboard-stats.ts';

test('renders the four real Guide Dashboard metrics', () => {
  const stats = guideDashboardStats({
    credits: 1250,
    leadsAcquired: 3,
    activeStudents: 2,
    openGuidanceLeads: 4,
  });
  assert.deepEqual(stats, [
    { label: 'Credits', value: 1250 },
    { label: 'Leads acquired', value: 3 },
    { label: 'Active students', value: 2 },
    { label: 'Open guidance leads', value: 4 },
  ]);
});

test('missing server fields default to zero with no free-leads card', () => {
  const stats = guideDashboardStats({});
  assert.deepEqual(
    stats.map((s) => s.value),
    [0, 0, 0, 0],
  );
  assert.equal(
    stats.some((s) => /free leads/i.test(s.label)),
    false,
  );
});

test('dashboard tab has no hardcoded Free leads used copy or quota fields', () => {
  const src = readFileSync(new URL('./tabs/dashboard.tsx', import.meta.url), 'utf8');
  assert.equal(/Free leads/i.test(src), false);
  assert.equal(/free_leads_(used|limit)/.test(src), false);
});
