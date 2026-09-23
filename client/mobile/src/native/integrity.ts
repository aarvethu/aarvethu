import NativeIntegrity from './specs/NativeIntegrity';
import {NativeModules} from 'react-native';

export async function deviceAttestation(nonce: string): Promise<string | null> {
  const native = NativeIntegrity || NativeModules.DeviceIntegrity;
  return native ? native.attest(nonce) : null;
}
