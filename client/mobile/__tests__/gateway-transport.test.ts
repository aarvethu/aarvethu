import {gatewayTransport, GatewayError} from '../src/lib/transports/gatewayTransport';
import {mobileConfig} from '../src/lib/config';
import {secureStore} from '../src/native/secure-store';
import {network} from '../src/native/network';

const json = (payload: unknown) => async () => payload;

describe('gateway transport', () => {
  const originalFetch = global.fetch;

  beforeEach(async () => {
    mobileConfig.gatewayUrl = 'https://gw.test';
    mobileConfig.otpUrl = 'https://otp.test';
    await secureStore.remove('access_token');
    await secureStore.remove('refresh_token');
  });

  afterEach(() => {
    global.fetch = originalFetch;
    jest.restoreAllMocks();
  });

  it('routes /auth/email/otp/* to the Vercel web origin and everything else to the gateway', async () => {
    global.fetch = jest.fn().mockResolvedValue({ok: true, status: 200, json: json({status: 'sent'})}) as any;
    await gatewayTransport('/auth/email/otp/request', {method: 'POST', body: '{}'});
    expect(global.fetch).toHaveBeenCalledWith('https://otp.test/api/auth/email/otp/request', expect.objectContaining({method: 'POST'}));
    await gatewayTransport('/student/profile');
    expect(global.fetch).toHaveBeenLastCalledWith('https://gw.test/api/student/profile', expect.anything());
  });

  it('routes /auth/google/mint to the Vercel web origin (JWKS + HMAC bridge)', async () => {
    global.fetch = jest.fn().mockResolvedValue({ok: true, status: 200, json: json({user: {role: 'student'}})}) as any;
    await gatewayTransport('/auth/google/mint', {method: 'POST', body: JSON.stringify({idToken: 'token'})});
    expect(global.fetch).toHaveBeenCalledWith('https://otp.test/api/auth/google/mint', expect.objectContaining({method: 'POST'}));
  });

  it('carries the server code and actualRole for a ROLE_MISMATCH', async () => {
    global.fetch = jest.fn().mockResolvedValue({
      ok: false,
      status: 403,
      json: json({error: 'wrong role', code: 'ROLE_MISMATCH', actualRole: 'guide'}),
    }) as any;
    await expect(gatewayTransport('/auth/google/mint', {method: 'POST', body: '{}'})).rejects.toMatchObject({
      status: 403,
      code: 'ROLE_MISMATCH',
      actualRole: 'guide',
    });
  });

  it('refreshes once on a 401 and replays a non-auth route', async () => {
    await secureStore.set('access_token', 'old-access');
    await secureStore.set('refresh_token', 'old-refresh');
    let calls = 0;
    global.fetch = jest.fn().mockImplementation(async (_url: string) => {
      calls += 1;
      if (calls === 1) {return {ok: false, status: 401, json: json({message: 'expired'})};}
      if (calls === 2) {return {ok: true, status: 200, json: json({access_token: 'new-access', refresh_token: 'new-refresh'})};}
      return {ok: true, status: 200, json: json({profile: {user_id: 'student-1'}})};
    }) as any;
    const result = await gatewayTransport<{profile: {user_id: string}}>('/student/profile');
    expect(result.profile.user_id).toBe('student-1');
    expect(calls).toBe(3);
    expect(await secureStore.get('access_token')).toBe('new-access');
  });

  it('never auto-refreshes an auth route', async () => {
    global.fetch = jest.fn().mockResolvedValue({ok: false, status: 401, json: json({message: 'unauthorized'})}) as any;
    await expect(gatewayTransport('/auth/me')).rejects.toMatchObject({status: 401});
    expect(global.fetch).toHaveBeenCalledTimes(1);
  });

  it('fails fast offline instead of burning the retry budget', async () => {
    jest.spyOn(network, 'isReachable').mockResolvedValue(false);
    global.fetch = jest.fn();
    await expect(gatewayTransport('/student/profile')).rejects.toBeInstanceOf(GatewayError);
    await expect(gatewayTransport('/student/profile')).rejects.toThrow(/offline/);
    expect(global.fetch).not.toHaveBeenCalled();
  });

  it('refuses a HIGH_VALUE mutation without native device attestation', async () => {
    global.fetch = jest.fn();
    await expect(gatewayTransport('/payments', {method: 'POST', body: '{}'})).rejects.toThrow(/attestation/);
    expect(global.fetch).not.toHaveBeenCalled();
  });

  it('rejects with 503 when the gateway URL is not configured', async () => {
    mobileConfig.gatewayUrl = '';
    await expect(gatewayTransport('/student/profile')).rejects.toMatchObject({status: 503, message: 'Gateway URL is not configured'});
  });
});