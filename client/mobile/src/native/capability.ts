import {NativeModules} from 'react-native';
import {mobileConfig, type CapabilityName} from '@mobile/lib/config';

/**
 * Resolves a lazily-loaded native capability module.
 *
 * Native never holds business logic; facades own the OS boundary and degrade
 * gracefully so the deletable mock prototype keeps working. A capability that is
 * switched off (`capabilities` in generated config) or absent at runtime resolves
 * to null, and the facade supplies a documented mock/no-op value.
 */
export function nativeModule<T>(name: string, capability: CapabilityName, turbo: T | null | undefined): T | null {
  if (!mobileConfig.capabilities[capability]) {
    return null;
  }
  return (turbo as T) || (NativeModules[name] as T) || null;
}

/** True while the process-memory UI sandbox transport is active. */
export const isMockTransport = () => mobileConfig.transport === 'mock';
