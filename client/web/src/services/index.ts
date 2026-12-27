"use client";
// Active data source facade. Screens import only from "@/services" so the
// persistence layer switches between the local prototype adapter and the live
// HTTP backend (NEXT_PUBLIC_DATA_SOURCE=http) with zero JSX changes.
import * as localStore from "./local/store";
import * as localActions from "./local/actions";
import * as localMapping from "./local/mapping-actions";
import * as httpStore from "./http/http-store";
import { dataSource } from "./config";
import { toast } from "sonner";

export * from "./local/mapping-actions";
export { CATEGORIES, PAGE_KEYS } from "@/data/seed";
export { ApiError } from "./errors";
export { dataSource } from "./config";

const live = dataSource === "http";

function pending(what: string): never {
  toast.error(`${what} is not connected to the live backend yet.`, { description: "Code NOT_SUPPORTED" });
  throw Object.assign(new Error("NOT_SUPPORTED"), { code: "NOT_SUPPORTED" });
}

// Store + session hooks: local prototype store or the HTTP slice store.
export const useStore: typeof localStore.useStore = live
  ? (httpStore.useStore as unknown as typeof localStore.useStore)
  : localStore.useStore;
export const useDb: typeof localStore.useDb = live ? httpStore.useDb : localStore.useDb;
export const useSession: typeof localStore.useSession = live ? httpStore.useSession : localStore.useSession;
export const useNotes: typeof localStore.useNotes = live ? httpStore.useNotes : localStore.useNotes;
export const actor: typeof localStore.actor = live ? httpStore.actor : localStore.actor;
export const no: typeof localStore.no = live ? httpStore.no : localStore.no;
export const notify: typeof localStore.notify = live ? httpStore.notify : localStore.notify;
export const tx: typeof localStore.tx = live
  ? (httpStore.tx as unknown as typeof localStore.tx)
  : localStore.tx;
export const setRole: typeof localStore.setRole = live ? httpStore.setRole : localStore.setRole;
export const loadDataset: typeof localStore.loadDataset = live ? httpStore.loadDataset : localStore.loadDataset;
export const toggleNotes: typeof localStore.toggleNotes = live ? httpStore.toggleNotes : localStore.toggleNotes;
export const setFlag: typeof localStore.setFlag = live ? httpStore.setFlag : localStore.setFlag;

// Actions not yet bound to a live endpoint refuse honestly instead of faking
// a local mutation (no silent demo state on production data).
export const acquireLead: typeof localActions.acquireLead = live
  ? ((id: string) => { void id; pending("Acquiring leads"); return false as never; }) as typeof localActions.acquireLead
  : localActions.acquireLead;
export const createOrder: typeof localActions.createOrder = live
  ? ((spec) => { void spec; pending("Checkout"); return ""; }) as typeof localActions.createOrder
  : localActions.createOrder;
export const payAttempt: typeof localActions.payAttempt = live
  ? ((...a) => { void a; pending("Payments"); return false; }) as typeof localActions.payAttempt
  : localActions.payAttempt;
export const replayWebhook: typeof localActions.replayWebhook = live
  ? ((id) => { void id; pending("Webhook replay"); return false as never; }) as typeof localActions.replayWebhook
  : localActions.replayWebhook;
export const requestRefund: typeof localActions.requestRefund = live
  ? ((...a) => { void a; pending("Refunds"); return false as never; }) as typeof localActions.requestRefund
  : localActions.requestRefund;
export const recommendRefund: typeof localActions.recommendRefund = live
  ? ((...a) => { void a; pending("Refund review"); return false as never; }) as typeof localActions.recommendRefund
  : localActions.recommendRefund;
export const decideRefund: typeof localActions.decideRefund = live
  ? ((...a) => { void a; pending("Refund decisions"); return false as never; }) as typeof localActions.decideRefund
  : localActions.decideRefund;
export const gatewayRefund: typeof localActions.gatewayRefund = live
  ? ((...a) => { void a; pending("Gateway refunds"); return false as never; }) as typeof localActions.gatewayRefund
  : localActions.gatewayRefund;
export const manualRefund: typeof localActions.manualRefund = live
  ? ((...a) => { void a; pending("Manual refunds"); return false as never; }) as typeof localActions.manualRefund
  : localActions.manualRefund;
export const sponsorClick: typeof localActions.sponsorClick = live
  ? ((collegeId) => { void collegeId; pending("Sponsored clicks"); return false as never; }) as typeof localActions.sponsorClick
  : localActions.sponsorClick;
// Claim sweep runs on every portal mount; the server owns it, so the HTTP
// path is a quiet no-op (0 swept) instead of throwing into the provider.
export const runClaimSweep: typeof localActions.runClaimSweep = live
  ? ((silent?: boolean) => { void silent; return 0; }) as typeof localActions.runClaimSweep
  : localActions.runClaimSweep;
export const grantOnce: typeof localActions.grantOnce = live
  ? ((d) => { void d; pending("Credit grants"); return false as never; }) as typeof localActions.grantOnce
  : localActions.grantOnce;
export const { PLATFORM_FEE, EXT_RESERVATION, DAY } = localActions;
