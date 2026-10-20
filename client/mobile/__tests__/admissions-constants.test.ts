import {fmtMoney, groupOf, maskMobile, ownershipDbValue, stageState, validPct} from '../src/lib/admissions-constants';

describe('admissions constants', () => {
  it('buckets statuses into the web APP_TABS groups', () => {
    expect(groupOf('submitted')).toBe('progress');
    expect(groupOf('under_review')).toBe('progress');
    expect(groupOf('offer')).toBe('offers');
    expect(groupOf('fee_pending')).toBe('offers');
    expect(groupOf('confirmed')).toBe('offers');
    expect(groupOf('withdrawn')).toBe('withdrawn');
    expect(groupOf('rejected')).toBe('all');
    expect(groupOf('offer_unavailable')).toBe('all');
    expect(groupOf('??')).toBe('all');
  });

  it('maps ownership display labels to the exact DB values', () => {
    expect(ownershipDbValue('Deemed University')).toBe('Deemed');
    expect(ownershipDbValue('Autonomous')).toBe('Autonomous College');
    expect(ownershipDbValue('Government')).toBe('Government');
    expect(ownershipDbValue(undefined)).toBeUndefined();
  });

  it('stages resolve from real timeline dates with a correction variant', () => {
    const {stages, correction} = stageState('correction_required', {submitted: '2026-01-01'});
    expect(stages[0]).toMatchObject({key: 'submitted', done: true, current: false});
    expect((stages as any).find((s: any) => s.key === 'review').done).toBe(false);
    expect((stages as any).find((s: any) => s.key === 'review').current).toBe(true);
    expect(correction).toBe(true);
  });

  it('validates percentages without inventing out-of-range numbers', () => {
    expect(validPct('82')).toBe(true);
    expect(validPct('101')).toBe(false);
    expect(validPct('-1')).toBe(false);
    expect(validPct('abc')).toBe(false);
    expect(validPct('')).toBe(false);
  });

  it('formats money in en-IN and masks mobiles', () => {
    expect(fmtMoney(125000)).toBe('₹1,25,000');
    expect(fmtMoney(null)).toBe('—');
    expect(maskMobile('9876543210')).toBe('********10');
    expect(maskMobile('')).toBe('Private');
  });
});