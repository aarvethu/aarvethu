import type {TurboModule} from 'react-native';
import {TurboModuleRegistry} from 'react-native';

/** Codegen contract for nonce-bound Play Integrity / App Attest evidence. */
export interface Spec extends TurboModule {
  attest(nonce: string): Promise<string | null>;
}

export default TurboModuleRegistry.get<Spec>('DeviceIntegrity');
