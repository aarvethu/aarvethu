// deployment-notice-gate.test.ts — unit tests for the /api/diag/otp probe gate.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { shouldProbeDeploymentNotice } from './deployment-notice-gate.ts';

test('skips the diagnosable probe on a production build', () => {
  assert.equal(shouldProbeDeploymentNotice('production', undefined), false);
  assert.equal(shouldProbeDeploymentNotice('production', 'production'), false);
});

test('probes on a Vercel preview or development build', () => {
  assert.equal(shouldProbeDeploymentNotice('production', 'preview'), true);
  assert.equal(shouldProbeDeploymentNotice('production', 'development'), true);
  assert.equal(shouldProbeDeploymentNotice('development', undefined), true);
});
