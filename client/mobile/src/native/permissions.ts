import NativePermissions from './specs/NativePermissions';
import {isMockTransport, nativeModule} from './capability';

export type PermissionStatus = 'granted' | 'denied' | 'undetermined' | 'unavailable';

const module = () => nativeModule('Permissions', 'permissions', NativePermissions);
const normalize = (value: string): PermissionStatus =>
  value === 'granted' || value === 'denied' || value === 'undetermined' ? value : 'undetermined';

/** Generic OS permission surface; replaces a heavy third-party permissions library. */
export const permissions = {
  async status(permission: string): Promise<PermissionStatus> {
    const native = module();
    if (!native) {
      return isMockTransport() ? 'granted' : 'unavailable';
    }
    try {
      return normalize(await native.getPermissionStatus(permission));
    } catch {
      return 'unavailable';
    }
  },
  async request(permission: string): Promise<PermissionStatus> {
    const native = module();
    if (!native) {
      return isMockTransport() ? 'granted' : 'unavailable';
    }
    try {
      return normalize(await native.requestPermission(permission));
    } catch {
      return 'unavailable';
    }
  },
  /** Opens this app's OS settings page when a permission is permanently denied. */
  async openSettings(): Promise<void> {
    const native = module();
    if (!native) {
      return;
    }
    try {
      await native.openAppSettings();
    } catch {
      /* Settings deep links are best-effort. */
    }
  },
};
