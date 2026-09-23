import {activeTransport} from './activeTransport';
export type RequestOptions = {method?: string; body?: string; headers?: Record<string, string>; signal?: AbortSignal};
export type Transport = <T>(path: string, options?: RequestOptions) => Promise<T>;
/** Single app request seam. Gateway selection requires the approved bearer grant. */
export const request: Transport = (path, options) => activeTransport(path, options);
