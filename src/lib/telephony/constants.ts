// Single source of truth for labels shown in the telephony UI (§4 of the brief).
// Edit labels here; the stored codes must stay stable.

import type { CallStatus, OutcomeCode, RecordingStatus } from "./types";

export type Tone = "grey" | "blue" | "green" | "amber" | "red";

export const CALL_STATUS: Record<CallStatus, { label: string; tone: Tone; pulse?: boolean }> = {
  initiating: { label: "Connecting…", tone: "grey" },
  ringing: { label: "Ringing", tone: "blue" },
  answered: { label: "In progress", tone: "green", pulse: true },
  completed: { label: "Completed", tone: "green" },
  no_answer: { label: "No answer", tone: "amber" },
  busy: { label: "Busy", tone: "amber" },
  failed: { label: "Failed", tone: "red" },
  cancelled: { label: "Cancelled", tone: "grey" },
};

export const ACTIVE_STATUSES: CallStatus[] = ["initiating", "ringing", "answered"];

export const OUTCOMES: { code: OutcomeCode; label: string }[] = [
  { code: "connected_info", label: "Connected – general enquiry" },
  { code: "interested", label: "Interested" },
  { code: "quote_sent", label: "Quote sent" },
  { code: "order_placed", label: "Order placed" },
  { code: "callback", label: "Callback requested" },
  { code: "not_interested", label: "Not interested" },
  { code: "no_answer", label: "No answer" },
  { code: "busy", label: "Busy" },
  { code: "wrong_number", label: "Wrong number" },
  { code: "switched_off", label: "Phone off / unreachable" },
  { code: "existing_order_support", label: "Existing order / delivery query" },
  { code: "complaint", label: "Complaint" },
  { code: "transferred", label: "Transferred to colleague" },
];

export const OUTCOME_LABEL = Object.fromEntries(OUTCOMES.map((o) => [o.code, o.label])) as Record<
  OutcomeCode,
  string
>;

/** Outcomes that require notes in the wrap-up. */
export const NOTES_REQUIRED: OutcomeCode[] = ["interested", "quote_sent", "callback", "not_interested", "transferred"];

/** Outcomes that require a next call date/time. */
export const NEXT_CALL_REQUIRED: OutcomeCode[] = ["callback", "interested"];

/** Outcomes that mean the customer was actually reached. */
export const CONNECTED_OUTCOMES: OutcomeCode[] = [
  "connected_info",
  "interested",
  "quote_sent",
  "order_placed",
  "callback",
  "not_interested",
  "wrong_number",
  "existing_order_support",
  "complaint",
  "transferred",
];

export const PRESENCE_LABEL = { ready: "Available", on_call: "On a call", offline: "Offline" } as const;

/** Source tag for calls placed from the softphone dial pad. */
export const DIALER_SOURCE = "dialer";

export const RECORDING_STATUS: Record<RecordingStatus, string> = {
  none: "Not recorded",
  pending: "Processing",
  ready: "Available",
  failed: "Failed",
};

/** §2.2 — wrap-up gate. Set NEXT_PUBLIC_TELEPHONY_WRAPUP_REQUIRED=false to relax it. */
export const WRAPUP_REQUIRED = process.env.NEXT_PUBLIC_TELEPHONY_WRAPUP_REQUIRED !== "false";

/** Extensions below this number are reserved (1001 = GSM gateway). */
export const MIN_AGENT_EXTENSION = 1002;

/** How often call history polls while a call is active. */
export const ACTIVE_POLL_MS = 5000;
