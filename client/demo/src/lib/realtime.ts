// realtime.ts — the singleton WebSocket manager (server-architecture §5.6a).
//
// One connection per browser tab replaces all short-interval polling. It is the
// read-side push channel: components stay dumb (TanStack Query is the only data
// path they see) and this module owns the socket lifecycle, reconnection, topic
// fan-out, and a tiny connection-state store for the polling fallback.
//
// The manager is generic: it maintains topic → handler sets. Implicit topics
// (notif:<email>, chats:student:<email> / chats:college:<collegeID>) are
// auto-subscribed by the server from the ticket identity, so the client only
// needs handlers for them. Client-chosen topics (chat:<id>) are subscribed over
// the wire and validated server-side (RLS).
//
// Session/connectivity gating (§5.5): open() refuses to request a ticket when
// the readable aarvethu_csrf cookie is absent; the shared auth-failure signal
// disconnects the socket immediately; and reconnect backoff pauses while the
// browser is offline (resuming on `online` or a successful REST response).
'use client';

import { ApiError, api } from '@/lib/api-client';
import { hasSessionCookie } from '@/lib/session-cookie';
import { subscribeApiSuccess, subscribeAuthFailure } from '@/lib/api-connectivity';
import { dataSource } from '@/services/config';

const API_BASE = '/api';

// ── Connection state store (for useSyncExternalStore / polling fallback) ──

type Listener = () => void;
let healthy = false;
const listeners = new Set<Listener>();

function emit() {
  for (const l of listeners) l();
}

// realtimeHealthy() reports whether the WebSocket is currently connected. The
// polled hooks use it to switch their refetchInterval off while live.
export function realtimeHealthy(): boolean {
  return healthy;
}

export function subscribeHealthy(listener: Listener): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

function setHealthy(v: boolean) {
  if (healthy === v) return;
  healthy = v;
  emit();
}

// ── WebSocket URL derivation ──

function wsUrl(): string {
  const explicit = process.env.NEXT_PUBLIC_WS_URL;
  if (explicit) {
    // Only honour an explicit WS host when it matches the page's own host (or
    // a local dev host). A stale remote host (e.g. a Render URL left in .env)
    // would otherwise spam 403 reconnect loops against the local API.
    try {
      const host = new URL(explicit).hostname;
      const sameHost =
        typeof window === 'undefined' ||
        host === window.location.hostname ||
        host === 'localhost' ||
        host === '127.0.0.1';
      if (sameHost) return explicit;
    } catch {
      return explicit;
    }
  }
  if (API_BASE.startsWith('http')) {
    const proto = API_BASE.startsWith('https') ? 'wss' : 'ws';
    return `${API_BASE.replace(/^https?/, proto)}/ws`;
  }
  const proto = window.location.protocol === 'https:' ? 'wss' : 'ws';
  return `${proto}://${window.location.host}/api/ws`;
}

// ── Realtime message types ──

interface ServerMessage {
  type: 'ready' | 'hb' | 'event';
  topic?: string;
  payload?: unknown;
}

interface ClientMessage {
  type: 'subscribe' | 'unsubscribe';
  topic: string;
}

type Handler = (topic: string, payload: unknown) => void;

const PING_TIMEOUT_MS = 60_000; // no message in 60s → force reconnect
const MAX_RECONNECT_MS = 30_000;
const MAX_CONSECUTIVE_AUTH_FAILURES = 3;

class Realtime {
  private socket: WebSocket | null = null;
  private handlers = new Map<string, Set<Handler>>();
  private reconnectAttempt = 0;
  private reconnectTimer: ReturnType<typeof setTimeout> | null = null;
  private heartbeatTimer: ReturnType<typeof setInterval> | null = null;
  private lastMessageAt = 0;
  private connectInFlight = false;
  private disposed = false;
  private authBlocked = false;
  private authFailures = 0;
  private onlineResumeHandler: (() => void) | null = null;

  constructor() {
    // While the browser reports offline, pause instead of hammering retries
    // (each failed attempt logs an ERR_* browser error). The polling fallback
    // takes over immediately; the online handler below resumes the socket.
    if (typeof window !== 'undefined') {
      window.addEventListener('offline', () => {
        if (this.reconnectTimer) {
          clearTimeout(this.reconnectTimer);
          this.reconnectTimer = null;
        }
        setHealthy(false);
        this.armOnlineResume();
      });
    }
  }

  // resume() restarts the manager after a connectivity recovery signal (a
  // successful REST response). It is a no-op if realtime was intentionally torn
  // down (a later login revives it through RealtimeBridge) or auth-blocked.
  resume() {
    if (this.disposed) return;
    if (this.authBlocked) return;
    if (realtimeHealthy()) return;
    this.connect();
  }

  // connect() opens the socket if not already connected or connecting.
  // The caller (RealtimeBridge) gates this on an authenticated user.
  connect() {
    // disconnect() is used while anonymous and on logout. A later successful
    // login must be able to revive this singleton rather than leave it sealed.
    this.disposed = false;
    if (this.authBlocked) return;
    if (this.socket && this.socket.readyState <= WebSocket.OPEN) return;
    if (this.connectInFlight) return;
    this.connectInFlight = true;
    this.open().finally(() => {
      this.connectInFlight = false;
    });
  }

  private async open() {
    if (dataSource === 'local') {
      setHealthy(false);
      return;
    }
    // Gate ticket issuance on the local session heuristic. The server clears the
    // readable aarvethu_csrf cookie whenever it invalidates the session, so its
    // absence is a reliable local "session is gone" signal: requesting a ticket
    // would only 401-loop against a session we can already see is dead. A later
    // login re-issues the cookie and RealtimeBridge calls connect() again.
    if (!hasSessionCookie()) {
      setHealthy(false);
      return;
    }

    let ticket = '';
    try {
      const res = await api<{ ticket: string }>('/ws/ticket', { method: 'POST' });
      ticket = res.ticket;
      this.authBlocked = false;
      this.authFailures = 0;
    } catch (error) {
      if (error instanceof ApiError && (error.status === 401 || error.status === 403)) {
        // A refresh or the Vercel↔API hop can fail transiently while the
        // session is still valid. Retry a bounded number of times before
        // sealing realtime; a hard auth failure still clears the user through
        // the shared session signal and RealtimeBridge calls disconnect().
        this.authFailures++;
        this.authBlocked = this.authFailures >= MAX_CONSECUTIVE_AUTH_FAILURES;
        setHealthy(false);
        if (!this.authBlocked) this.scheduleReconnect();
        return;
      }
      this.scheduleReconnect();
      return;
    }

    if (this.disposed) return;

    const url = `${wsUrl()}?ticket=${encodeURIComponent(ticket)}`;
    const ws = new WebSocket(url);
    this.socket = ws;
    this.lastMessageAt = Date.now();

    ws.onopen = () => {
      this.reconnectAttempt = 0;
      setHealthy(true);
      this.startHeartbeat();
      // (Re)subscribe every client-chosen chat topic on (re)connect.
      this.resubscribe();
    };

    ws.onmessage = (ev) => {
      this.lastMessageAt = Date.now();
      this.dispatch(ev.data);
    };

    ws.onclose = (ev) => {
      if (this.socket !== ws) return;
      setHealthy(false);
      this.stopHeartbeat();
      this.socket = null;
      // Auth/policy rejections (expired ticket, forbidden origin) must not
      // spin a reconnect loop; wait for a later login or REST recovery.
      if (ev.code === 4401 || ev.code === 4403 || ev.code === 1008) {
        this.authBlocked = true;
        return;
      }
      if (!this.disposed) this.scheduleReconnect();
    };

    ws.onerror = () => {
      // onclose follows; nothing to do here.
    };
  }

  private dispatch(raw: string) {
    let msg: ServerMessage;
    try {
      msg = JSON.parse(raw);
    } catch {
      return;
    }
    if (msg.type === 'event' && msg.topic) {
      const set = this.handlers.get(msg.topic);
      if (set) {
        for (const h of [...set]) h(msg.topic, msg.payload);
      }
    }
    // ready and hb are liveness-only frames. onmessage has already refreshed
    // lastMessageAt, so neither needs application-level dispatch.
  }

  // subscribe registers a handler for a topic. For client-chosen chat topics it
  // also sends a subscribe frame when connected.
  subscribe(topic: string, handler: Handler): () => void {
    let set = this.handlers.get(topic);
    if (!set) {
      set = new Set();
      this.handlers.set(topic, set);
    }
    set.add(handler);
    if (topic.startsWith('chat:')) this.send({ type: 'subscribe', topic });
    return () => this.unsubscribe(topic, handler);
  }

  private unsubscribe(topic: string, handler: Handler) {
    const set = this.handlers.get(topic);
    if (!set) return;
    set.delete(handler);
    if (set.size === 0) {
      this.handlers.delete(topic);
      if (topic.startsWith('chat:')) this.send({ type: 'unsubscribe', topic });
    }
  }

  private resubscribe() {
    for (const topic of this.handlers.keys()) {
      if (topic.startsWith('chat:')) this.send({ type: 'subscribe', topic });
    }
  }

  private send(msg: ClientMessage) {
    if (this.socket && this.socket.readyState === WebSocket.OPEN) {
      this.socket.send(JSON.stringify(msg));
    }
  }

  private startHeartbeat() {
    this.stopHeartbeat();
    this.heartbeatTimer = setInterval(() => {
      const now = Date.now();
      if (now - this.lastMessageAt > PING_TIMEOUT_MS) {
        // Server sends a visible hb data frame with each protocol ping. If no
        // data arrived, the socket is likely dead — force a reconnect. Only
        // close an OPEN socket; a CONNECTING one would emit a spurious "closed
        // before the connection is established" console error.
        if (this.socket && this.socket.readyState === WebSocket.OPEN) {
          this.socket.close();
        }
      }
    }, PING_TIMEOUT_MS);
  }

  private stopHeartbeat() {
    if (this.heartbeatTimer) {
      clearInterval(this.heartbeatTimer);
      this.heartbeatTimer = null;
    }
  }

  private scheduleReconnect() {
    if (this.disposed) return;
    // Do not schedule backoff while the browser is offline — every attempt would
    // fail immediately and log a browser network error. Wait for the online
    // event instead.
    if (typeof navigator !== 'undefined' && !navigator.onLine) {
      this.armOnlineResume();
      return;
    }
    if (this.reconnectTimer) clearTimeout(this.reconnectTimer);
    // Exponential backoff with jitter, capped.
    const base = Math.min(1000 * 2 ** this.reconnectAttempt, MAX_RECONNECT_MS);
    const jitter = base * 0.2 * Math.random();
    const delay = Math.round(base + jitter);
    this.reconnectAttempt++;
    this.reconnectTimer = setTimeout(() => this.connect(), delay);
  }

  // armOnlineResume() registers a one-time online listener that resumes the
  // socket once the browser regains connectivity. Idempotent.
  private armOnlineResume() {
    if (typeof window === 'undefined' || this.onlineResumeHandler) return;
    this.onlineResumeHandler = () => {
      this.removeOnlineResume();
      this.connect();
    };
    window.addEventListener('online', this.onlineResumeHandler, { once: true });
  }

  private removeOnlineResume() {
    if (typeof window !== 'undefined' && this.onlineResumeHandler) {
      window.removeEventListener('online', this.onlineResumeHandler);
    }
    this.onlineResumeHandler = null;
  }

  // disconnect() tears down the socket and stops reconnecting (logout).
  disconnect() {
    this.disposed = true;
    this.authBlocked = false;
    this.authFailures = 0;
    this.reconnectAttempt = 0;
    if (this.reconnectTimer) {
      clearTimeout(this.reconnectTimer);
      this.reconnectTimer = null;
    }
    this.removeOnlineResume();
    this.stopHeartbeat();
    const ws = this.socket;
    this.socket = null;
    // Only close an OPEN socket. A CONNECTING one is dropped by reference —
    // the onclose guard (this.socket !== ws) already prevents any reconnect and
    // disposed = true blocks scheduleReconnect, so nothing leaks and no
    // half-open teardown console error is emitted.
    if (ws && ws.readyState === WebSocket.OPEN) ws.close();
    setHealthy(false);
  }
}

export const realtime = new Realtime();

// Tear the socket down the moment the shared session signal reports a
// definitive auth failure, rather than waiting for React state to propagate
// through RealtimeBridge. disconnect() is idempotent and resets counters, so a
// later successful login revives the singleton.
subscribeAuthFailure(() => realtime.disconnect());

// A successful (2xx) REST response is the cheapest "network is back" signal.
// Resume a degraded, non-auth-blocked socket without waiting for the backoff.
subscribeApiSuccess(() => realtime.resume());
