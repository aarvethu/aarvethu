import {profileCompletion} from '../src/lib/profile-completion';

describe('profile completion (web profileCompletionPct parity)', () => {
  it('returns 0 for an empty profile', () => {
    expect(profileCompletion(undefined)).toBe(0);
    expect(profileCompletion({})).toBe(0);
  });

  it('scores the exact 5 checks at 20% each', () => {
    const base = {personal: {}, academic: {}, preferences: {}} as any;
    expect(profileCompletion(base)).toBe(0);
    base.personal.dob = '2005-01-01';
    expect(profileCompletion(base)).toBe(20);
    base.personal.address = 'Bengaluru';
    base.academic.tenth = '88';
    expect(profileCompletion(base)).toBe(60);
    base.academic.twelfth = '92';
    expect(profileCompletion(base)).toBe(80);
    base.preferences.course = 'B.Tech Computer Science';
    expect(profileCompletion(base)).toBe(100);
  });

  it('schema-drift fields such as personal.state do not count', () => {
    const profile = {personal: {state: 'Karnataka', district: 'X', city: 'Y'}, academic: {}, preferences: {}} as any;
    expect(profileCompletion(profile)).toBe(0);
  });
});