import NativeNetwork from './specs/NativeNetwork';
import {nativeModule} from './capability';

export type NetworkStatus = {connected: boolean; type: string};

const UNKNOWN: NetworkStatus = {connected: true, type: 'unknown'};
const module = () => nativeModule('Network', 'network', NativeNetwork);

function parse(value: string): NetworkStatus {
  try {
    const data = JSON.parse(value) as {connected?: unknown; type?: unknown};
    return {connected: data.connected !== false, type: typeof data.type === 'string' ? data.type : 'unknown'};
  } catch {
    return UNKNOWN;
  }
}

/**
 * Connectivity surface. Unknown/unlinked reads as reachable so a missing module
 * never fabricates an offline state (fail-open to the network, not to silence).
 */
export const network = {
  async status(): Promise<NetworkStatus> {
    const native = module();
    if (!native) {
      return UNKNOWN;
    }
    try {
      return parse(await native.getStatus());
    } catch {
      return UNKNOWN;
    }
  },
  async isReachable(): Promise<boolean> {
    return (await this.status()).connected;
  },
};
