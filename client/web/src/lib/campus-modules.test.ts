// campus-modules.test.ts — unit tests for the server-flag gate on the Second
// Dashboard modules and the sandboxed learning catalogue.
// Run with: node --test src/lib/campus-modules.test.ts
import assert from 'node:assert/strict';
import test from 'node:test';
import {
  CAMPUS_MODULES,
  LEARNING_CATALOGUE_MODULE_KEY,
  isCampusModuleEnabled,
  isLearningCatalogueEnabled,
} from './campus-modules.ts';

test('dashboard module list has 13 unique keys with 10 live', () => {
  assert.equal(CAMPUS_MODULES.length, 13);
  assert.equal(new Set(CAMPUS_MODULES.map((m) => m.key)).size, 13);
  assert.equal(CAMPUS_MODULES.filter((m) => m.readiness === 'live').length, 10);
});

test('live module follows the server flag and fails closed when absent', () => {
  const live = CAMPUS_MODULES.find((m) => m.readiness === 'live');
  assert.ok(live);
  assert.equal(isCampusModuleEnabled(live, { [live.key]: true }), true);
  assert.equal(isCampusModuleEnabled(live, { [live.key]: false }), false);
  assert.equal(isCampusModuleEnabled(live, {}), false);
  assert.equal(isCampusModuleEnabled(live, undefined), false);
});

test('coming-soon module stays off even when flagged enabled', () => {
  const soon = CAMPUS_MODULES.find((m) => m.readiness === 'coming_soon');
  assert.ok(soon);
  assert.equal(isCampusModuleEnabled(soon, { [soon.key]: true }), false);
});

test('learning catalogue is gated by its server flag only', () => {
  assert.equal(isLearningCatalogueEnabled({ [LEARNING_CATALOGUE_MODULE_KEY]: true }), true);
  assert.equal(isLearningCatalogueEnabled({ [LEARNING_CATALOGUE_MODULE_KEY]: false }), false);
  assert.equal(isLearningCatalogueEnabled({}), false);
  assert.equal(isLearningCatalogueEnabled(undefined), false);
});
