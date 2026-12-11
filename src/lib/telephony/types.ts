// Domain types for the Phase 0 telephony UI.
// Field names mirror the call-record fields in the brief (§5) in camelCase.

export type Role = "sales_agent" | "manager" | "admin" | "super_admin" | "creator";

export interface User {
  id: string;
  name: string;
  role: Role;
}

export type CallDirection = "outbound" | "inbound";

export type CallStatus =
  | "initiating"
  | "ringing"
  | "answered"
  | "completed"
  | "no_answer"
  | "busy"
  | "failed"
  | "cancelled";

export type TransferType = "blind" | "warm";

/** Live availability of a colleague, from the PBX extension state. */
export type Presence = "ready" | "on_call" | "offline";

export type RecordingStatus = "none" | "pending" | "ready" | "failed";

export type OutcomeCode =
  | "connected_info"
  | "interested"
  | "quote_sent"
  | "order_placed"
  | "callback"
  | "not_interested"
  | "no_answer"
  | "busy"
  | "wrong_number"
  | "switched_off"
  | "existing_order_support"
  | "complaint"
  | "transferred";

export interface CallRecord {
  id: string;
  direction: CallDirection;
  status: CallStatus;
  customerId: string | null; // null = unknown inbound caller not yet linked
  number: string;
  simId: string;
  extension: string | null;
  /** Agent who placed the call (outbound) or the SIM's assigned agent (inbound). */
  agentId: string;
  /** Who actually answered. Differs from agentId on overflow. */
  answeredByUserId: string | null;
  isOverflow: boolean;
  source: string | null; // e.g. "customer_page", "missed_call_callback"
  startedAt: string;
  ringingAt: string | null;
  answeredAt: string | null;
  endedAt: string | null;
  durationSec: number; // talk time (answered → ended)
  failureReason: string | null;
  recordingStatus: RecordingStatus;
  recordingFailureReason: string | null;
  /** False for calls made before mandatory wrap-up went live; they never block an agent. */
  wrapupRequired: boolean;
  // Wrap-up (§5.1)
  outcomeCode: OutcomeCode | null;
  wrapupNotes: string | null;
  nextCallAt: string | null;
  relatedQuoteId: string | null;
  relatedOrderId: string | null;
  wrapupCompletedAt: string | null;
  wrapupByUserId: string | null;
  contactHistoryId: string | null;
  // Transfer (blind = sent straight through, warm = agent spoke to the colleague first)
  /** Set on the leg the agent handed over. */
  transferredToUserId: string | null;
  /** Set on the new leg the colleague received. */
  transferredFromUserId: string | null;
  transferType: TransferType | null;
  /** Why it was transferred; shown to the colleague while it rings. */
  transferNote: string | null;
  /** Calls placed from the dial pad may be closed without a wrap-up. */
  wrapupSkippedAt: string | null;
  // Missed-call handling
  missedHandledAt: string | null;
  missedHandledByUserId: string | null;
}

export interface Customer {
  id: string;
  name: string;
  phones: string[];
  city: string;
  tags: string[];
  assignedAgentId: string;
  isLead: boolean;
  createdAt: string;
}

export interface Quote {
  id: string;
  customerId: string;
  title: string;
  amount: number;
  createdAt: string;
  status: "draft" | "sent" | "accepted" | "expired";
}

export interface Order {
  id: string;
  customerId: string;
  amount: number;
  createdAt: string;
  status: "pending" | "dispatched" | "delivered" | "cancelled";
}

/** The existing manual Contact / "Have you called?" history. */
export interface ContactEntry {
  id: string;
  customerId: string;
  userId: string;
  at: string;
  outcomeCode: OutcomeCode | null;
  outcomeLabel: string;
  notes: string;
  durationSec: number | null;
  nextCallAt: string | null;
  pbxCallId: string | null; // null = manual entry
}

export interface Sim {
  id: string;
  label: string;
  msisdn: string;
  gatewayChannel: string;
  assignedAgentId: string | null;
  concurrencyLimit: number;
  dailyCallLimit: number;
  dailyMinutesLimit: number;
  maxCallDurationMin: number;
  enabled: boolean;
}

export interface Extension {
  id: string;
  userId: string;
  number: string;
  sipPassword: string;
  enabled: boolean;
}

export interface AuditEntry {
  id: string;
  at: string;
  userId: string;
  action: string;
  detail: string;
}

export interface GatewayCheck {
  at: string;
  ok: boolean;
  message: string;
}
