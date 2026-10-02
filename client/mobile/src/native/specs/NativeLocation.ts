import type {TurboModule} from 'react-native';
import {TurboModuleRegistry} from 'react-native';

/**
 * Codegen contract for OS location + native reverse geocoding.
 * `getCurrentPosition` and `reverseGeocode` return JSON strings.
 */
export interface Spec extends TurboModule {
  getPermissionStatus(): Promise<string>;
  requestPermission(): Promise<string>;
  getCurrentPosition(): Promise<string>;
  reverseGeocode(latitude: number, longitude: number): Promise<string>;
}

export default TurboModuleRegistry.get<Spec>('Location');
