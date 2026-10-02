import NativeDevice from './specs/NativeDevice';
import {nativeModule} from './capability';

export type DeviceInfo = {appVersion: string; buildNumber: string; isRooted: boolean};

const FALLBACK: DeviceInfo = {appVersion: '0.1.0', buildNumber: '1', isRooted: false};
const module = () => nativeModule('Device', 'device', NativeDevice);

/** App/build metadata plus a root/jailbreak signal that feeds device attestation. */
export async function deviceInfo(): Promise<DeviceInfo> {
  const native = module();
  if (!native) {
    return FALLBACK;
  }
  try {
    const data = JSON.parse(await native.getInfo()) as Partial<DeviceInfo>;
    return {
      appVersion: typeof data.appVersion === 'string' ? data.appVersion : FALLBACK.appVersion,
      buildNumber: typeof data.buildNumber === 'string' ? data.buildNumber : FALLBACK.buildNumber,
      isRooted: data.isRooted === true,
    };
  } catch {
    return FALLBACK;
  }
}
