import NativeSecureStore from './specs/NativeSecureStore';
import {NativeModules} from 'react-native';
import {mobileConfig} from '@mobile/lib/config';

// The fallback survives only for the running mock session. It is never durable
// and therefore cannot silently weaken release token storage.
const mockSession = new Map<string, string>();
function vault() {const native = NativeSecureStore || NativeModules.SecureStore; if (!native && mobileConfig.transport === 'gateway') {throw new Error('Native secure storage is required for gateway mode');} return native;}
export const secureStore = {
  async get(key: string): Promise<string | null> { const native = vault(); return native ? native.get(key) : mockSession.get(key) ?? null; },
  async set(key: string, value: string): Promise<void> { const native = vault(); if (native) {return native.set(key, value);} mockSession.set(key, value); },
  async remove(key: string): Promise<void> { const native = vault(); if (native) {return native.remove(key);} mockSession.delete(key); },
};
