"use client";
// Slice 0 foundation: role-scoped HTTP slice store. Each portal role registers
// loaders that fetch ONLY the data that role's endpoints permit, and the store
// holds those slices in memory. No whole-DB dump: a slice is loaded only when
// the route's role asks for it, and a mutation invalidates exactly the slices
// it names so the next render refetches from the server.
import { create } from "zustand";
import { fetchSession, type PortalRole } from "./session";
import { codeOf, messageOf } from "./errors";

export type SliceLoader<T = unknown> = () => Promise<T>;

export interface SliceState {
  role: PortalRole;
  slices: Record<string, unknown>;
  loading: Record<string, boolean>;
  errors: Record<string, { code: string; message: string } | undefined>;
  sync: (role?: PortalRole) => Promise<void>;
  load: (key: string, loader: SliceLoader) => Promise<unknown>;
  invalidate: (keys: string | "*") => Promise<void>;
  reset: () => void;
}

const loaders = new Map<string, SliceLoader>();

/** Register a role-scoped slice loader (called once at module init). */
export function registerSlice(key: string, loader: SliceLoader): void {
  loaders.set(key, loader);
}

let hydrating: Promise<void> | null = null;

export const useSliceStore = create<SliceState>((set, get) => ({
  role: "guest",
  slices: {},
  loading: {},
  errors: {},

  async sync(role) {
    if (hydrating) return hydrating;
    hydrating = (async () => {
      const nextRole = role ?? (await fetchSession()).role;
      if (nextRole !== get().role) {
        // Role changed (login/logout/role switch): drop the previous role's slices.
        set({ role: nextRole, slices: {}, errors: {}, loading: {} });
      }
      const keys = [...loaders.keys()].filter((k) => k.startsWith(`${nextRole}:`));
      await Promise.all(keys.map((k) => get().load(k, loaders.get(k)!)));
    })();
    try {
      await hydrating;
    } finally {
      hydrating = null;
    }
  },

  async load(key, loader) {
    set((s) => ({ loading: { ...s.loading, [key]: true }, errors: { ...s.errors, [key]: undefined } }));
    try {
      const data = await loader();
      set((s) => ({ slices: { ...s.slices, [key]: data }, loading: { ...s.loading, [key]: false } }));
      return data;
    } catch (e) {
      set((s) => ({
        loading: { ...s.loading, [key]: false },
        errors: { ...s.errors, [key]: { code: codeOf(e), message: messageOf(e) } },
      }));
      throw e;
    }
  },

  async invalidate(keys) {
    const all = [...loaders.keys()];
    const wanted = typeof keys === "string" ? [keys] : keys;
    const targets = keys === "*" ? all : all.filter((k) => wanted.some((p) => k.endsWith(`:${p}`) || k === p));
    await Promise.all(targets.map((k) => get().load(k, loaders.get(k)!)));
  },

  reset() {
    set({ role: "guest", slices: {}, loading: {}, errors: {} });
  },
}));
