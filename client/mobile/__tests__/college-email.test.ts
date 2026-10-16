import {
  isFreeMailDomain,
  isInstitutionalEmail,
  emailDomain,
} from '@mobile/lib/college-email';

describe('college-email', () => {
  it('blocks free-mail providers (exact host)', () => {
    expect(isFreeMailDomain('x@gmail.com')).toBe(true);
    expect(isFreeMailDomain('x@googlemail.com')).toBe(true);
    expect(isFreeMailDomain('x@zoho.com')).toBe(true);
    expect(isInstitutionalEmail('x@outlook.com')).toBe(false);
  });

  it('allows institution-hosted hosts', () => {
    expect(isInstitutionalEmail('Principal@SASC.EDU.IN')).toBe(true);
    expect(isInstitutionalEmail('office@mail.college.edu.in')).toBe(true);
    expect(isFreeMailDomain('user@gmail.com.evil.com')).toBe(false);
  });

  it('rejects malformed addresses', () => {
    expect(isInstitutionalEmail('')).toBe(false);
    expect(isInstitutionalEmail('nope')).toBe(false);
  });

  it('emailDomain extracts the host', () => {
    expect(emailDomain('  Faizal@Gmail.COM ')).toBe('gmail.com');
    expect(emailDomain('no-at-sign')).toBe('');
  });
});