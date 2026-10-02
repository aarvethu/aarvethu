import type {TurboModule} from 'react-native';
import {TurboModuleRegistry} from 'react-native';

/**
 * Codegen contract for generic permission checks and the OS app-settings deep link.
 * `permission` uses logical names (notifications, location, camera, microphone).
 */
export interface Spec extends TurboModule {
  getPermissionStatus(permission: string): Promise<string>;
  requestPermission(permission: string): Promise<string>;
  openAppSettings(): Promise<void>;
}

export default TurboModuleRegistry.get<Spec>('Permissions');
