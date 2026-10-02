import {notifications} from '@mobile/native/notifications';
import {detectLocation} from '@mobile/native/location';
import {permissions} from '@mobile/native/permissions';
import {network} from '@mobile/native/network';
import {deviceInfo} from '@mobile/native/device';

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
});
