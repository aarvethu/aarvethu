// api-connectivity.ts — shared browser API reachability state.
// HTTP remains authoritative for reads and mutations; this only lets the auth
// and realtime layers react promptly when the upstream returns or disappears.
'use client';

export type ApiConnectivity = 'unknown' | 'available' | 'unavailable';

type Listener = (state: ApiConnectivity) => void;
type SuccessListener = () => void;
type AuthFailureListener = () => void;

let state: ApiConnectivity = 'unknown';
const listeners = new Set<Listener>();
const successListeners = new Set<SuccessListener>();
const authFailureListeners = new Set<AuthFailureListener>();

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

// Emitted once a request has received 401 and the single-flight refresh has
// failed. AuthProvider consumes this to clear stale in-memory identity, which
// also tears down realtime and prevents an anonymous browser from retrying
// ticket/refresh forever.
export function subscribeAuthFailure(listener: AuthFailureListener): () => void {
  authFailureListeners.add(listener);
  return () => authFailureListeners.delete(listener);
}

export function markAuthFailure() {
  for (const listener of [...authFailureListeners]) listener();
}

export function markApiAvailable(notifySuccess = true) {
  if (state !== 'available') {
    state = 'available';
    for (const listener of listeners) listener(state);
  }
  if (notifySuccess) {
    for (const listener of successListeners) listener();
  }
}

export function markApiUnavailable() {
  if (state === 'unavailable') return;
  state = 'unavailable';
  for (const listener of listeners) listener(state);
}
