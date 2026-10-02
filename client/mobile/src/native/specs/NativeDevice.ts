import type {TurboModule} from 'react-native';
import {TurboModuleRegistry} from 'react-native';

/** Codegen contract for app/build metadata and a root/jailbreak signal. Returns JSON. */
export interface Spec extends TurboModule {
  getInfo(): Promise<string>;
}

export default TurboModuleRegistry.get<Spec>('Device');
