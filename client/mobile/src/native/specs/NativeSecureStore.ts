import type {TurboModule} from 'react-native';
import {TurboModuleRegistry} from 'react-native';

/** Codegen contract for the native Keychain/Keystore token vault. */
export interface Spec extends TurboModule {
  get(key: string): Promise<string | null>;
  set(key: string, value: string): Promise<void>;
  remove(key: string): Promise<void>;
}

export default TurboModuleRegistry.get<Spec>('SecureStore');
