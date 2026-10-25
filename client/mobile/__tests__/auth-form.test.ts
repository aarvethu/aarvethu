import {authErrorMessage, mobileError, OTP_LENGTH, sanitizeDigits} from '@mobile/lib/auth-form';
import {GatewayError} from '@mobile/lib/transports/gatewayTransport';

describe('auth-form helpers', () => {
  describe('sanitizeDigits', () => {
    it('keeps only digits and caps the length', () => {
      expect(sanitizeDigits('12a3#4', 6)).toBe('1234');
      expect(sanitizeDigits('1234567890', 6)).toBe('123456');
      expect(sanitizeDigits('', OTP_LENGTH)).toBe('');
    });
  });

  describe('mobileError', () => {
    it('accepts an Indian mobile starting 6–9', () => {
      expect(mobileError('9876543210')).toBe('');
    });
    it('rejects a non-Indian or malformed number with shared copy', () => {
      expect(mobileError('1234567890')).not.toBe('');
      expect(mobileError('98765')).not.toBe('');
      expect(mobileError('98765432101')).not.toBe('');
      expect(mobileError('999999999a')).not.toBe('');
    });
    it('is empty when not required and blank, required copy when required', () => {
      expect(mobileError('')).toBe('');
      expect(mobileError('', true)).not.toBe('');
    });
  });

  describe('authErrorMessage', () => {
    it('maps 503 to transport-unavailable copy', () => {
      expect(authErrorMessage(new GatewayError(503, 'Gateway URL is not configured'))).toBe('The service is unavailable. Check your connection and try again.');
    });
    it('maps 429 to rate-limit copy', () => {
      expect(authErrorMessage(new GatewayError(429, 'rate limited'))).toBe('Too many requests — please wait a moment and try again.');
    });
    it('maps 5xx to the incident-reference copy', () => {
      expect(authErrorMessage(new GatewayError(500, 'ERR-ABCDEF01'))).toContain('Reference: ERR-ABCDEF01');
    });
    it('surfaces a validated 4xx message verbatim', () => {
      expect(authErrorMessage(new GatewayError(401, 'Invalid OTP'))).toBe('Invalid OTP');
    });
    it('names the actual role for a ROLE_MISMATCH and sends the user to the web', () => {
      expect(authErrorMessage(new GatewayError(403, 'wrong role', 'ROLE_MISMATCH', 'guide'))).toBe(
        'This Google account is registered as a guide. Use the guide portal on the web.',
      );
      expect(authErrorMessage(new GatewayError(403, 'wrong role', 'ROLE_MISMATCH', 'college'))).toBe(
        'This Google account is registered as a college partner. Use the college partner portal on the web.',
      );
    });
    it('maps an aborted request to timeout copy', () => {
      expect(authErrorMessage(Object.assign(new Error('aborted'), {name: 'AbortError'}))).toBe('The service took too long to respond. Please try again.');
    });
    it('falls back to the error message / fallback for unknown shapes', () => {
      expect(authErrorMessage(new Error('boom'))).toBe('boom');
      expect(authErrorMessage(undefined, 'fallback')).toBe('fallback');
    });
  });
});