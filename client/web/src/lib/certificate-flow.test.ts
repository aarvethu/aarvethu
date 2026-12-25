import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  certificateStatusLabel,
  certificateStatusVariant,
  certificateOwnerLine,
  parseCertificatesResponse,
} from './certificate-flow.ts';

test('certificateStatusLabel maps every stored return status', () => {
  assert.equal(certificateStatusLabel('held'), 'Held by college');
  assert.equal(certificateStatusLabel('dispatched'), 'Dispatched');
  assert.equal(certificateStatusLabel('received'), 'Received');
  assert.equal(certificateStatusLabel('unknown'), 'unknown');
});

test('certificateStatusVariant keeps received as success and dispatched as info', () => {
  assert.equal(certificateStatusVariant('received'), 'success');
  assert.equal(certificateStatusVariant('dispatched'), 'info');
  assert.equal(certificateStatusVariant('held'), 'warning');
});

test('certificateOwnerLine identifies the signed-in student', () => {
  assert.equal(certificateOwnerLine('Asha R', 'ARV-STU-0001'), 'Asha R · ARV-STU-0001');
  assert.equal(certificateOwnerLine('Asha R', undefined), 'Asha R');
  assert.equal(certificateOwnerLine('', 'ARV-STU-0001'), 'ARV-STU-0001');
  assert.equal(certificateOwnerLine(null, null), 'Your account');
});

test('parseCertificatesResponse accepts the server envelope and keeps all fields', () => {
  const rows = parseCertificatesResponse({
    certificates: [
      { id: 'c1', application_id: 'a1', app_number: 'APP-1', status: 'dispatched', courier_ref: 'CR-9', note: 'Sent' },
    ],
  });
  assert.deepEqual(rows, [
    { id: 'c1', application_id: 'a1', app_number: 'APP-1', status: 'dispatched', courier_ref: 'CR-9', note: 'Sent' },
  ]);
});

test('parseCertificatesResponse refuses malformed payloads instead of rendering blanks', () => {
  assert.throws(() => parseCertificatesResponse(null), /Unexpected certificates response/);
  assert.throws(() => parseCertificatesResponse({ items: [] }), /Unexpected certificates response/);
  assert.throws(() => parseCertificatesResponse({ certificates: [{ id: 'c1' }] }), /Malformed certificate record/);
});
