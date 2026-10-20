import {parseRedirect, PENDING_REDIRECT_KEY, takePendingRedirect} from '../src/lib/auth-redirect';
// secureStore uses a mock fallback under the 'mock' transport (no native vault),
// which is what this jest environment runs on.
import {secureStore} from '@mobile/native/secure-store';

describe('auth redirect intent', () => {
  afterEach(async () => {await secureStore.remove(PENDING_REDIRECT_KEY);});

  it('parses deep-link URLs into allowed student-shell targets', () => {
    expect(parseRedirect('aarvethu://applications?focus=app-1&pay=1')?.path).toBe('applications');
    expect(parseRedirect('https://app.aarvethu.in/profile?tab=personal')?.path).toBe('profile');
    expect(parseRedirect('aarvethu://application?'))?.toBeNull();
    expect(parseRedirect('aarvethu://search')).toEqual({path: 'search', params: {}});
  });

  it('rejects anything off the whitelist (no attacker-controlled destination)', () => {
    expect(parseRedirect('aarvethu://chats/abc')).toBeNull();
    expect(parseRedirect('https://evil.example/deep')).toBeNull();
    expect(parseRedirect('aarvethu://colleges/college-1')).toBeNull();
  });

  it('preserves query params for focus/pay/tab intents', () => {
    const target = parseRedirect('aarvethu://applications?focus=app-42&tab=offers')!;
    expect(target.path).toBe('applications');
    expect(target.params.focus).toBe('app-42');
    expect(target.params.tab).toBe('offers');
  });

  it('consumes the stored intent and enforces the 15-minute expiry', async () => {
    await secureStore.set(PENDING_REDIRECT_KEY, JSON.stringify({path: 'search', params: {}, at: Date.now()}));
    expect((await takePendingRedirect())?.path).toBe('search');
    // consumed — second read is empty
    expect(await takePendingRedirect()).toBeNull();
    // expired
    await secureStore.set(PENDING_REDIRECT_KEY, JSON.stringify({path: 'search', params: {}, at: Date.now() - 16 * 60 * 1000}));
    expect(await takePendingRedirect()).toBeNull();
  });
});