import type {TurboModule} from 'react-native';
import {TurboModuleRegistry} from 'react-native';

/**
 * Codegen contract for OS notification permission and local posting.
 * Complex payloads are JSON strings so the contract stays primitive-only.
 */
export interface Spec extends TurboModule {
  getPermissionStatus(): Promise<string>;
  requestPermission(): Promise<string>;
  postLocalNotification(title: string, body: string): Promise<void>;
}

export default TurboModuleRegistry.get<Spec>('Notifications');
