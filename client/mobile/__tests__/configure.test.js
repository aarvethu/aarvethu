// Gateway cutover readiness (Phase 2): the refusal rules that configure.js
// enforces before a build can claim production parity.
const fs = require('fs');
const path = require('path');
const {validateGateway} = require('../scripts/configure');

describe('configure.js gateway refusal', () => {
  it('refuses a non-HTTPS gateway URL', () => {
    expect(validateGateway({mode: 'gateway', url: 'http://gw', webUrl: 'https://web.test', androidXml: '<pin-set>', iosPlist: '<key>NSPinnedDomains</key>'})).toBe('Gateway mode needs an HTTPS AARVETHU_GATEWAY_URL');
  });

  it('refuses gateway mode without a web (Vercel) OTP origin', () => {
    expect(validateGateway({mode: 'gateway', url: 'https://gw.test', webUrl: '', androidXml: '<pin-set>', iosPlist: '<key>NSPinnedDomains</key>'})).toBe('Gateway mode needs an HTTPS AARVETHU_WEB_URL');
  });

  it('refuses gateway mode without Android + iOS certificate pins', () => {
    expect(validateGateway({mode: 'gateway', url: 'https://gw.test', webUrl: 'https://web.test', androidXml: '', iosPlist: '<key>NSPinnedDomains</key>'})).toBe('Configure real Android and iOS certificate pins before enabling gateway mode');
    expect(validateGateway({mode: 'gateway', url: 'https://gw.test', webUrl: 'https://web.test', androidXml: '<pin-set>', iosPlist: ''})).toBe('Configure real Android and iOS certificate pins before enabling gateway mode');
  });

  it('accepts a fully pinned HTTPS gateway configuration', () => {
    expect(validateGateway({mode: 'gateway', url: 'https://gw.test', webUrl: 'https://web.test', androidXml: '<pin-set>', iosPlist: '<key>NSPinnedDomains</key>'})).toBeNull();
  });

  it('is inert for the default mock transport (never gates local dev)', () => {
    expect(validateGateway({mode: 'mock', url: '', webUrl: '', androidXml: '', iosPlist: ''})).toBeNull();
  });

  it('refuses an unknown transport value', () => {
    expect(validateGateway({mode: 'other', url: '', webUrl: '', androidXml: '', iosPlist: ''})).toBe('AARVETHU_TRANSPORT must be mock or gateway');
  });
});

describe('configure.js generated mobile config', () => {
  it('emits the Google sign-in client-id block (disabled by default)', () => {
    const contents = fs.readFileSync(path.join(__dirname, '../src/lib/config.ts'), 'utf8');
    expect(contents).toContain('GoogleAuthConfig');
    expect(contents).toContain("'device' | 'googleAuth'");
    expect(contents).toContain('serverClientId');
    expect(contents).toContain('googleAuth:');
  });

  it('emits the dev-mock OTP block for the student mobile gate', () => {
    const contents = fs.readFileSync(path.join(__dirname, '../src/lib/config.ts'), 'utf8');
    expect(contents).toContain('OtpMockConfig');
    expect(contents).toContain('otpMock:');
    expect(contents).toContain('devCode');
  });
});