// Pure rules: wrap-up validation, call gating and status transitions.
// Kept free of React so they are unit-tested and can move server-side unchanged.

import { DIALER_SOURCE, NEXT_CALL_REQUIRED, NOTES_REQUIRED } from "./constants";
import { canUseTelephony } from "./permissions";
import type { CallRecord, CallStatus, Extension, OutcomeCode, Presence, User } from "./types";

// ---------- Wrap-up ----------

export interface WrapUpInput {
  outcomeCode: OutcomeCode | null;
  notes: string;
  nextCallAt: string | null;
  /** Unknown inbound callers must be linked or turned into a lead. */
  needsCustomerLink: boolean;
  customerId: string | null;
}

export interface WrapUpErrors {
  outcome?: string;
  notes?: string;
  nextCallAt?: string;
  customer?: string;
}

export function notesRequired(code: OutcomeCode | null): boolean {
  return !!code && NOTES_REQUIRED.includes(code);
}

export function nextCallRequired(code: OutcomeCode | null): boolean {
  return !!code && NEXT_CALL_REQUIRED.includes(code);
}

export function validateWrapUp(input: WrapUpInput, now = new Date()): WrapUpErrors {
  const errors: WrapUpErrors = {};
  if (!input.outcomeCode) errors.outcome = "Choose an outcome";
  if (notesRequired(input.outcomeCode) && !input.notes.trim()) errors.notes = "Notes are required for this outcome";
  if (nextCallRequired(input.outcomeCode)) {
    if (!input.nextCallAt) errors.nextCallAt = "Set the next call date and time";
    else if (new Date(input.nextCallAt).getTime() < now.getTime() - 60_000)
      errors.nextCallAt = "Next call must be in the future";
  }
  if (input.needsCustomerLink && !input.customerId) errors.customer = "Link a customer or create a lead";
  return errors;
}

export function isWrapUpValid(input: WrapUpInput, now = new Date()): boolean {
  return Object.keys(validateWrapUp(input, now)).length === 0;
}

/** Default outcome suggested from the system status; the agent still confirms it. */
export function defaultOutcomeFor(call: Pick<CallRecord, "status" | "failureReason"> & Partial<Pick<CallRecord, "transferredToUserId">>): OutcomeCode | null {
  if (call.transferredToUserId) return "transferred";
  switch (call.status) {
    case "no_answer":
      return "no_answer";
    case "busy":
      return "busy";
    case "failed":
      return /unreachable|switched off|not reachable/i.test(call.failureReason ?? "") ? "switched_off" : null;
    default:
      return null;
  }
}

/** A call needs a wrap-up once it has ended and the agent handled or attempted it. */
export function needsWrapUp(call: CallRecord): boolean {
  if (call.wrapupCompletedAt || call.wrapupSkippedAt || !call.wrapupRequired) return false;
  if (!isTerminal(call.status)) return false;
  // A transfer the colleague never picked up was never theirs to log.
  if (call.transferredFromUserId && !call.answeredAt) return false;
  // Inbound calls that rang out without the agent touching them are "missed", not wrap-ups.
  if (call.direction === "inbound" && !call.answeredAt && call.failureReason === "Rang out") return false;
  return true;
}

/** Dial-pad calls are often quick checks, so the agent may skip their wrap-up. */
export function canSkipWrapUp(call: Pick<CallRecord, "source">): boolean {
  return call.source === DIALER_SOURCE;
}

// ---------- Dial pad ----------

export interface DialedNumber {
  /** What we store and show, e.g. "+92 300 1234567". */
  display: string;
  /** Digits only, for matching against stored numbers. */
  key: string;
  valid: boolean;
}

/** Last 10 digits of a Pakistani number, so 0300…, 92300… and +92 300… compare equal. */
export function phoneKey(n: string): string {
  const d = n.replace(/\D/g, "");
  if (d.startsWith("92") && d.length === 12) return d.slice(2);
  if (d.startsWith("0") && d.length === 11) return d.slice(1);
  return d;
}

/** Normalise what the agent typed on the dial pad. Short codes and extensions pass through as typed. */
export function normalizeDialed(input: string): DialedNumber {
  const raw = input.replace(/[^\d+*#]/g, "");
  const digits = raw.replace(/\D/g, "");
  const key = phoneKey(raw);
  const pk = /^(?:\+?92|0)?(3\d{9})$/.exec(raw);
  if (pk) {
    const m = pk[1];
    return { display: `+92 ${m.slice(0, 3)} ${m.slice(3)}`, key, valid: true };
  }
  const land = /^(?:\+?92|0)([1-9]\d)(\d{6,8})$/.exec(raw);
  if (land) return { display: `+92 ${land[1]} ${land[2]}`, key, valid: true };
  return { display: raw, key, valid: digits.length >= 7 && digits.length <= 15 && !/[*#]/.test(raw) };
}

// ---------- Transfer targets ----------

export interface TransferTarget {
  user: User;
  extension: string | null;
  presence: Presence | "no_extension";
  available: boolean;
}

/** Everyone with telephony access except the agent, available ones first. */
export function transferTargets(users: User[], extensions: Extension[], presence: Record<string, Presence>, meId: string): TransferTarget[] {
  const rank = { ready: 0, on_call: 1, offline: 2, no_extension: 3 } as const;
  return users
    .filter((u) => u.id !== meId && canUseTelephony(u.role))
    .map((u) => {
      const ext = extensions.find((e) => e.userId === u.id && e.enabled) ?? null;
      const p: TransferTarget["presence"] = ext ? (presence[u.id] ?? "offline") : "no_extension";
      return { user: u, extension: ext?.number ?? null, presence: p, available: p === "ready" };
    })
    .sort((a, b) => rank[a.presence] - rank[b.presence] || a.user.name.localeCompare(b.user.name));
}

// ---------- Call gating (CallButton disabled reasons, §3.1) ----------

export type SoftphoneStatus =
  | "disconnected"
  | "connecting"
  | "ready"
  | "mic_blocked"
  | "no_extension"
  | "not_configured"
  | "error";

export interface GateInput {
  softphone: SoftphoneStatus;
  hasActiveCall: boolean;
  hasPendingWrapUp: boolean;
  wrapUpRequired: boolean;
  anySimAvailable: boolean;
}

/** Returns why a call cannot be placed, or null if it can. Disconnected is allowed: we connect first. */
export function callBlockedReason(g: GateInput): string | null {
  if (g.softphone === "not_configured") return "Phone system not configured";
  if (g.softphone === "no_extension") return "No extension assigned — ask a manager";
  if (g.softphone === "mic_blocked") return "Microphone blocked";
  if (g.hasActiveCall) return "You're already on a call";
  if (g.hasPendingWrapUp && g.wrapUpRequired) return "Finish wrap-up first";
  if (!g.anySimAvailable) return "Daily call limit reached on all SIMs";
  if (g.softphone === "connecting") return "Softphone connecting…";
  return null;
}

// ---------- Status transitions ----------

const TERMINAL: CallStatus[] = ["completed", "no_answer", "busy", "failed", "cancelled"];

export function isTerminal(status: CallStatus): boolean {
  return TERMINAL.includes(status);
}

const ALLOWED: Record<CallStatus, CallStatus[]> = {
  initiating: ["ringing", "answered", "failed", "cancelled", "busy"],
  ringing: ["answered", "no_answer", "busy", "failed", "cancelled"],
  answered: ["completed", "failed"],
  completed: [],
  no_answer: [],
  busy: [],
  failed: [],
  cancelled: [],
};

export function canTransition(from: CallStatus, to: CallStatus): boolean {
  return ALLOWED[from].includes(to);
}

/** Apply a status change, stamping timestamps. Invalid transitions are ignored (returns the same call). */
export function transition(
  call: CallRecord,
  to: CallStatus,
  at: Date,
  extra: Partial<Pick<CallRecord, "answeredByUserId" | "failureReason">> = {},
): CallRecord {
  if (!canTransition(call.status, to)) return call;
  const iso = at.toISOString();
  const next: CallRecord = { ...call, status: to, ...extra };
  if (to === "ringing") next.ringingAt = iso;
  if (to === "answered") {
    next.answeredAt = iso;
    // §5.2: whoever clicked Answer owns the call, which also fixes overflow attribution.
    next.answeredByUserId = extra.answeredByUserId ?? call.answeredByUserId ?? call.agentId;
  }
  if (isTerminal(to)) {
    next.endedAt = iso;
    next.durationSec = call.answeredAt ? Math.max(0, Math.round((at.getTime() - Date.parse(call.answeredAt)) / 1000)) : 0;
    if (to === "completed" && call.answeredAt) next.recordingStatus = "pending";
  }
  return next;
}
