import {notifications} from '@mobile/native/notifications';
import {detectLocation} from '@mobile/native/location';
import {permissions} from '@mobile/native/permissions';
import {network} from '@mobile/native/network';
import {deviceInfo} from '@mobile/native/device';
import {googleAuth, googleAuthConfigured} from '@mobile/native/google-auth';
import {mobileConfig} from '@mobile/lib/config';

/**
 * The deletable mock prototype must keep working: with no native module linked
 * (as in this Jest environment) every capability degrades to a documented
 * mock/no-op rather than throwing.
 */
describe('native capability facades in mock transport', () => {
  it('reports notification permission as granted and posts as a no-op', async () => {
    await expect(notifications.permissionStatus()).resolves.toBe('granted');
    await expect(notifications.requestPermission()).resolves.toBe('granted');
    await expect(notifications.post('Title', 'Body')).resolves.toBeUndefined();
  });

  it('reports generic permissions as granted', async () => {
    await expect(permissions.status('location')).resolves.toBe('granted');
    await expect(permissions.request('notifications')).resolves.toBe('granted');
    await expect(permissions.openSettings()).resolves.toBeUndefined();
  });

  it('fails open to reachable when no network module is linked', async () => {
    await expect(network.isReachable()).resolves.toBe(true);
    await expect(network.status()).resolves.toEqual({connected: true, type: 'unknown'});
  });

  it('returns fallback device metadata without a native module', async () => {
    await expect(deviceInfo()).resolves.toEqual({appVersion: '0.1.0', buildNumber: '1', isRooted: false});
  });

  it('returns the documented Coimbatore fixture for location', async () => {
    await expect(detectLocation()).resolves.toEqual({state: 'Tamil Nadu', district: 'Coimbatore', city: 'Coimbatore', latitude: 11.0168, longitude: 76.9558});
  });

  it('returns a deterministic mock Google credential so the sandbox loops end-to-end', async () => {
    expect(googleAuthConfigured()).toBe(true);
    await expect(googleAuth.signInWithGoogle()).resolves.toEqual({
      idToken: 'mock-google-id-token',
      email: 'student@aarvethu.local',
    });
  });

  it('disables Google sign-in when the googleAuth capability is off', async () => {
    const previous = mobileConfig.capabilities.googleAuth;
    mobileConfig.capabilities.googleAuth = false;
    try {
      expect(googleAuthConfigured()).toBe(false);
      await expect(googleAuth.signInWithGoogle()).resolves.toBeNull();
    } finally {
      mobileConfig.capabilities.googleAuth = previous;
    }
  });
});
