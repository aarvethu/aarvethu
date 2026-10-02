import NativeNotifications from './specs/NativeNotifications';
import {isMockTransport, nativeModule} from './capability';

export type PermissionStatus = 'granted' | 'denied' | 'undetermined' | 'unavailable';

const module = () => nativeModule('Notifications', 'notifications', NativeNotifications);
const normalize = (value: string): PermissionStatus =>
  value === 'granted' || value === 'denied' || value === 'undetermined' ? value : 'undetermined';

/**
 * OS notification capability. In the mock sandbox (or when the module is not
 * linked) permission reads as `granted` and posts are best-effort no-ops.
 */
export const notifications = {
  async permissionStatus(): Promise<PermissionStatus> {
    const native = module();
    if (!native) {
      return isMockTransport() ? 'granted' : 'unavailable';
    }
    try {
      return normalize(await native.getPermissionStatus());
    } catch {
      return 'unavailable';
    }
  },
  async requestPermission(): Promise<PermissionStatus> {
    const native = module();
    if (!native) {
      return isMockTransport() ? 'granted' : 'unavailable';
    }
    try {
      return normalize(await native.requestPermission());
    } catch {
      return 'unavailable';
    }
  },
  /** Best-effort local notification; delivery failure never breaks a caller. */
  async post(title: string, body: string): Promise<void> {
    const native = module();
    if (!native) {
      return;
    }
    try {
      await native.postLocalNotification(title, body);
    } catch {
      /* Notifications are advisory; the server remains the source of truth. */
    }
  },
};
