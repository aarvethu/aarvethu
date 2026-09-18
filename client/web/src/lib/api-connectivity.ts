// api-connectivity.ts — shared browser API reachability state.
// HTTP remains authoritative for reads and mutations; this only lets the auth
// and realtime layers react promptly when the upstream returns or disappears.
'use client';

export type ApiConnectivity = 'unknown' | 'available' | 'unavailable';

type Listener = (state: ApiConnectivity) => void;
type SuccessListener = () => void;

let state: ApiConnectivity = 'unknown';
const listeners = new Set<Listener>();
const successListeners = new Set<SuccessListener>();

export function apiConnectivity(): ApiConnectivity {
  return state;
}

export function subscribeApiConnectivity(listener: Listener): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

// HTTP success is emitted even when the state is already available: a healthy
// REST response is the quickest safe signal to retry a degraded WS channel.
export function subscribeApiSuccess(listener: SuccessListener): () => void {
  successListeners.add(listener);
  return () => successListeners.delete(listener);
}

export function markApiAvailable() {
  if (state !== 'available') {
    state = 'available';
    for (const listener of listeners) listener(state);
  }
  for (const listener of successListeners) listener();
}

export function markApiUnavailable() {
  if (state === 'unavailable') return;
  state = 'unavailable';
  for (const listener of listeners) listener(state);
}
