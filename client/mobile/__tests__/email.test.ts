import {emailError, INVALID_EMAIL_MESSAGE, isEmailShape} from '@mobile/lib/email';

describe('email shape + inline error (mobile copy of web lib/email.ts)', () => {
  it('accepts a well-shaped address', () => {
    expect(isEmailShape('student@example.com')).toBe(true);
    expect(emailError('student@example.com')).toBe('');
  });
  it('rejects malformed shapes with shared copy', () => {
    expect(emailError('a@.com')).toBe(INVALID_EMAIL_MESSAGE);
    expect(emailError('test@gmail')).toBe(INVALID_EMAIL_MESSAGE);
    expect(emailError('no-at-sign')).toBe(INVALID_EMAIL_MESSAGE);
  });
  it('is empty when blank unless required', () => {
    expect(emailError('')).toBe('');
    expect(emailError('   ')).toBe('');
    expect(emailError('', true)).toBe(INVALID_EMAIL_MESSAGE);
  });
});