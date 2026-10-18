// partner-track.test.ts — unit tests for the /partner hub's pure deep-link
// rules.
// Run with: node --test src/lib/partner-track.test.ts   (Node ≥ 22 strips TS types).
//
// The hub now absorbs the retired /guide-register URL, so the ?type= resolution
// and the "should this landing scroll to the form" decision must be exact — a
// regression here either strands a redirected guide at the hero or opens the
// wrong tab.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  DEFAULT_PARTNER_TRACK,
  PARTNER_TRACKS,
  isPartnerTrack,
  resolvePartnerTrack,
  shouldAutoScrollToPartnerForm,
} from './partner-track.ts';

test('isPartnerTrack accepts only the four known tracks', () => {
  for (const t of PARTNER_TRACKS) assert.equal(isPartnerTrack(t), true, t);
  for (const bad of ['', 'College', 'guides', null, undefined, 3, {}]) {
    assert.equal(isPartnerTrack(bad as unknown), false, String(bad));
  }
});

test('resolvePartnerTrack selects the deep-linked tab', () => {
  assert.equal(resolvePartnerTrack('guide'), 'guide');
  assert.equal(resolvePartnerTrack('learning'), 'learning');
  assert.equal(resolvePartnerTrack('career'), 'career');
  assert.equal(resolvePartnerTrack('college'), 'college');
});

test('resolvePartnerTrack falls back to college for absent/unknown values', () => {
  assert.equal(resolvePartnerTrack(null), DEFAULT_PARTNER_TRACK);
  assert.equal(resolvePartnerTrack(undefined), DEFAULT_PARTNER_TRACK);
  assert.equal(resolvePartnerTrack(''), DEFAULT_PARTNER_TRACK);
  assert.equal(resolvePartnerTrack('garbage'), DEFAULT_PARTNER_TRACK);
});

test('a ?type= deep link auto-scrolls to the form', () => {
  assert.equal(shouldAutoScrollToPartnerForm('guide', null), true);
  assert.equal(shouldAutoScrollToPartnerForm('college', null), true);
  // An unknown type is not a deep link and must not scroll.
  assert.equal(shouldAutoScrollToPartnerForm('garbage', null), false);
});

test('a loginEmail handoff auto-scrolls even without a type', () => {
  assert.equal(shouldAutoScrollToPartnerForm(null, 'a@b.com'), true);
  assert.equal(shouldAutoScrollToPartnerForm(null, '  a@b.com  '), true);
  // A blank handoff is not intent.
  assert.equal(shouldAutoScrollToPartnerForm(null, ''), false);
  assert.equal(shouldAutoScrollToPartnerForm(null, '   '), false);
});

test('plain /partner keeps the hero at the top', () => {
  assert.equal(shouldAutoScrollToPartnerForm(null, null), false);
});
