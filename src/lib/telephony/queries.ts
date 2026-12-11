// Read-side queries used by My Calls, the customer pages and the summary tiles (§3.7, §9).
// Each takes already role-scoped calls (see permissions.scopeCalls).

import { CONNECTED_OUTCOMES } from "./constants";
import type { CallDirection, CallRecord, CallStatus, ContactEntry, OutcomeCode } from "./types";

export type RangeKey = "today" | "week" | "month" | "custom";

export interface CallFilters {
  range: RangeKey;
  from?: string; // yyyy-mm-dd, custom only
  to?: string;
  direction?: CallDirection | "";
  outcome?: OutcomeCode | "none" | "";
  status?: CallStatus | "";
}

export function rangeBounds(f: Pick<CallFilters, "range" | "from" | "to">, now = new Date()): [number, number] {
  const start = new Date(now);
  start.setHours(0, 0, 0, 0);
  const end = now.getTime() + 1;
  if (f.range === "today") return [start.getTime(), end];
  if (f.range === "week") {
    const day = (start.getDay() + 6) % 7; // Monday start
    return [start.getTime() - day * 86_400_000, end];
  }
  if (f.range === "month") return [new Date(start.getFullYear(), start.getMonth(), 1).getTime(), end];
  const from = f.from ? new Date(`${f.from}T00:00:00`).getTime() : 0;
  const to = f.to ? new Date(`${f.to}T23:59:59`).getTime() : end;
  return [from, to];
}

export function filterCalls(calls: CallRecord[], f: CallFilters, now = new Date()): CallRecord[] {
  const [from, to] = rangeBounds(f, now);
  return calls.filter((c) => {
    const t = Date.parse(c.startedAt);
    if (t < from || t > to) return false;
    if (f.direction && c.direction !== f.direction) return false;
    if (f.status && c.status !== f.status) return false;
    if (f.outcome === "none" && c.outcomeCode) return false;
    if (f.outcome && f.outcome !== "none" && c.outcomeCode !== f.outcome) return false;
    return true;
  });
}

export function missedCalls(calls: CallRecord[], includeHandled = false): CallRecord[] {
  return calls
    .filter((c) => c.direction === "inbound" && c.status === "no_answer" && (includeHandled || !c.missedHandledAt))
    .sort((a, b) => Date.parse(b.startedAt) - Date.parse(a.startedAt));
}

/**
 * Callbacks due today or overdue. Only the latest wrap-up per customer counts,
 * so a callback disappears once someone calls the customer again and wraps up.
 */
export function callbacksDue(calls: CallRecord[], now = new Date()): CallRecord[] {
  const endOfDay = new Date(now);
  endOfDay.setHours(23, 59, 59, 999);
  const latestByCustomer = new Map<string, CallRecord>();
  for (const c of calls) {
    if (!c.wrapupCompletedAt || !c.customerId) continue;
    const prev = latestByCustomer.get(c.customerId);
    if (!prev || Date.parse(c.wrapupCompletedAt) > Date.parse(prev.wrapupCompletedAt!)) latestByCustomer.set(c.customerId, c);
  }
  return [...latestByCustomer.values()]
    .filter((c) => c.nextCallAt && Date.parse(c.nextCallAt) <= endOfDay.getTime())
    .sort((a, b) => Date.parse(a.nextCallAt!) - Date.parse(b.nextCallAt!));
}

export interface SummaryTiles {
  callsMade: number;
  connected: number;
  talkTimeSec: number;
  missedInbound: number;
  callbacksDueToday: number;
  wrapUpPct: number | null;
}

export function summarize(callsInRange: CallRecord[], allScopedCalls: CallRecord[], now = new Date()): SummaryTiles {
  const ended = callsInRange.filter((c) => c.endedAt);
  const needWrap = ended.filter((c) => !(c.direction === "inbound" && c.status === "no_answer" && !c.answeredAt));
  const wrapped = needWrap.filter((c) => c.wrapupCompletedAt).length;
  return {
    callsMade: callsInRange.filter((c) => c.direction === "outbound").length,
    connected: callsInRange.filter((c) => c.answeredAt).length,
    talkTimeSec: callsInRange.reduce((s, c) => s + c.durationSec, 0),
    missedInbound: callsInRange.filter((c) => c.direction === "inbound" && c.status === "no_answer").length,
    callbacksDueToday: callbacksDue(allScopedCalls, now).length,
    wrapUpPct: needWrap.length ? Math.round((wrapped / needWrap.length) * 100) : null,
  };
}

/** §9 data-quality metrics, for the manager view. */
export function dataQuality(calls: CallRecord[], contacts: ContactEntry[]) {
  const ended = calls.filter((c) => c.endedAt && !(c.direction === "inbound" && c.status === "no_answer" && !c.answeredAt));
  const answered = calls.filter((c) => c.answeredAt && c.endedAt);
  return {
    wrapUpPct: ended.length ? Math.round((ended.filter((c) => c.wrapupCompletedAt).length / ended.length) * 100) : null,
    softphoneSharePct: contacts.length ? Math.round((contacts.filter((c) => c.pbxCallId).length / contacts.length) * 100) : null,
    recordingPct: answered.length ? Math.round((answered.filter((c) => c.recordingStatus === "ready").length / answered.length) * 100) : null,
    connectRatePct: ended.length
      ? Math.round((ended.filter((c) => c.outcomeCode && CONNECTED_OUTCOMES.includes(c.outcomeCode)).length / ended.length) * 100)
      : null,
  };
}

export function callsToCsv(rows: CallRecord[], name: (id: string | null) => string, customer: (id: string | null) => string): string {
  const head = ["Call ID", "Started", "Direction", "Customer", "Number", "Agent", "Answered by", "Status", "Outcome", "Duration (s)", "Notes", "Next call", "Recording"];
  const esc = (v: unknown) => `"${String(v ?? "").replace(/"/g, '""')}"`;
  const lines = rows.map((c) =>
    [c.id, c.startedAt, c.direction, customer(c.customerId), c.number, name(c.agentId), name(c.answeredByUserId), c.status, c.outcomeCode ?? "", c.durationSec, c.wrapupNotes ?? "", c.nextCallAt ?? "", c.recordingStatus]
      .map(esc)
      .join(","),
  );
  return [head.map(esc).join(","), ...lines].join("\n");
}
