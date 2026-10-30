import {deviceAttestation} from '@mobile/native/integrity';
import {secureStore} from '@mobile/native/secure-store';
import {network} from '@mobile/native/network';
import {mobileConfig} from '../config';
import type {RequestOptions, Transport} from '../request';

const TIMEOUT = 10_000;
const RETRIES = [250, 750];
const HIGH_VALUE = new Set(['/applications', '/payments']);
const pause = (ms: number) => new Promise(resolve => setTimeout(resolve, ms));
let refreshFlight: Promise<boolean> | null = null;

/** True for a multipart upload body (fetch must own the boundary). */
const isFormData = (value: unknown): value is FormData =>
  typeof FormData !== 'undefined' && value instanceof FormData;

export class GatewayError extends Error {
  constructor(
    public status: number,
    message: string,
    /** Machine-readable server code (e.g. ROLE_MISMATCH), when provided. */
    public code?: string,
    /** Post-credential role hint returned with ROLE_MISMATCH. */
    public actualRole?: string,
  ) {super(message); this.name = 'GatewayError';}
}

async function fetchTimed(path: string, options: RequestInit): Promise<Response> {
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), TIMEOUT);
  // The email-OTP lifecycle lives in the web client (Vercel), so those routes
  // are sent to the web origin instead of the Go gateway (user-directed
  // 2026-10-11, AGENTS.md §3.2). Everything else uses the gateway.
  // The email-OTP lifecycle and the Google mint handler live in the web client
  // (Vercel); they are sent to the web origin instead of the Go gateway
  // (user-directed 2026-10-11, AGENTS.md §3.2). Everything else uses the gateway.
  const base = (path.startsWith('/auth/email/otp/') || path === '/auth/google/mint')
    ? mobileConfig.otpUrl
    : mobileConfig.gatewayUrl;
  if (!base) {throw new GatewayError(503, 'API URL is not configured');}
  try {
    return await fetch(`${base}/api${path}`, {...options, signal: controller.signal});
  } finally {clearTimeout(timeout);}
}

async function refreshOnce(): Promise<boolean> {
  if (!refreshFlight) {
    refreshFlight = (async () => {
      const token = await secureStore.get('refresh_token');
      if (!token) {return false;}
      const response = await fetchTimed('/auth/refresh', {method: 'POST', headers: {Authorization: `Bearer ${token}`}});
      if (!response.ok) {return false;}
      const payload = await response.json() as {access_token?: string; refresh_token?: string};
      if (!payload.access_token) {return false;}
      await secureStore.set('access_token', payload.access_token);
      if (payload.refresh_token) {await secureStore.set('refresh_token', payload.refresh_token);}
      return true;
    })().finally(() => {refreshFlight = null;});
  }
  return refreshFlight;
}

async function run(path: string, options?: RequestOptions, retried = false): Promise<Response> {
  const token = await secureStore.get('access_token');
  // A failed native attestation never falls back to an unprotected mutation.
  const attestation = HIGH_VALUE.has(path) ? await deviceAttestation(`${Date.now()}-${Math.random().toString(36).slice(2)}`) : null;
  if (HIGH_VALUE.has(path) && !attestation) {throw new GatewayError(503, 'Device attestation is unavailable');}
  const response = await fetchTimed(path, {
    method: options?.method || 'GET', body: options?.body,
    headers: {
      // A multipart body must let fetch set its own boundary; only JSON bodies
      // declare the content type (KYC upload, AGENTS §3.12).
      ...(isFormData(options?.body) ? {} : {'Content-Type': 'application/json'}),
      ...(token ? {Authorization: `Bearer ${token}`} : {}),
      ...(attestation ? {'X-Device-Attestation': attestation} : {}),
      ...options?.headers,
    },
  });
  if (response.status === 401 && !retried && !path.startsWith('/auth/') && await refreshOnce()) {return run(path, options, true);}
  return response;
}

export const gatewayTransport: Transport = async <T>(path: string, options?: RequestOptions): Promise<T> => {
  if (!mobileConfig.gatewayUrl) {throw new GatewayError(503, 'Gateway URL is not configured');}
  // Fail fast offline instead of burning the retry budget on a dead radio.
  if (!(await network.isReachable())) {throw new GatewayError(503, 'You appear to be offline');}
  const attempts = (options?.method || 'GET').toUpperCase() === 'GET' ? RETRIES.length + 1 : 1;
  let failure: unknown;
  for (let attempt = 0; attempt < attempts; attempt++) {
    try {
      const response = await run(path, options);
      if (!response.ok) {
        const payload = await response.json().catch(() => ({})) as {
          error?: string; message?: string; code?: string; actualRole?: string;
        };
        throw new GatewayError(
          response.status,
          payload.error || payload.message || 'Request failed',
          typeof payload.code === 'string' ? payload.code : undefined,
          typeof payload.actualRole === 'string' ? payload.actualRole : undefined,
        );
      }
      if (response.status === 204) {return undefined as T;}
      return await response.json() as T;
    } catch (error) {
      failure = error;
      if (error instanceof GatewayError && error.status < 500) {break;}
      if (attempt < attempts - 1) {await pause(RETRIES[attempt]);}
    }
  }
  throw failure;
};
