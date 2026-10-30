import {activeTransport} from './activeTransport';
export type RequestOptions = {method?: string; body?: string | FormData; headers?: Record<string, string>; signal?: AbortSignal};
export type Transport = <T>(path: string, options?: RequestOptions) => Promise<T>;

/** Single app request seam. Gateway selection requires the approved bearer grant. */

// 428 = the mobile-verification hold. The transports treat it as a server
// status; the app needs it to drive the VerifyMobile gate mid-session, exactly
// like the web's MOBILE_REQUIRED_EVENT. Listeners present in the consumers
// (RootNavigator) — broadcast, never awaited.
const mobileRequiredListeners = new Set<() => void>();
export function onNeedsMobileVerification(listener: () => void): () => void {
  mobileRequiredListeners.add(listener);
  return () => {mobileRequiredListeners.delete(listener);};
}

export async function request<T>(path: string, options?: RequestOptions): Promise<T> {
  try {
    return await activeTransport<T>(path, options);
  } catch (error) {
    if ((error as {status?: number})?.status === 428) {
      mobileRequiredListeners.forEach(listener => listener());
    }
    throw error;
  }
}