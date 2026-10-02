import type {TurboModule} from 'react-native';
import {TurboModuleRegistry} from 'react-native';

/** Codegen contract for connectivity/reachability. Returns a JSON status string. */
export interface Spec extends TurboModule {
  getStatus(): Promise<string>;
}

export default TurboModuleRegistry.get<Spec>('Network');
