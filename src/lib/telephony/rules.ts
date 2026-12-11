// Pure rules: wrap-up validation, call gating and status transitions.
// Kept free of React so they are unit-tested and can move server-side unchanged.

import { NEXT_CALL_REQUIRED, NOTES_REQUIRED } from "./constants";
import type { CallRecord, CallStatus, OutcomeCode } from "./types";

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
export function defaultOutcomeFor(call: Pick<CallRecord, "status" | "failureReason">): OutcomeCode | null {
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
  if (call.wrapupCompletedAt || !call.wrapupRequired) return false;
  if (!isTerminal(call.status)) return false;
  // Inbound calls that rang out without the agent touching them are "missed", not wrap-ups.
  if (call.direction === "inbound" && !call.answeredAt && call.failureReason === "Rang out") return false;
  return true;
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
