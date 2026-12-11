import { describe, expect, it } from "vitest";
import { buildSeed } from "../seed";
import { callBlockedReason, canTransition, defaultOutcomeFor, needsWrapUp, transition, validateWrapUp, type GateInput } from "../rules";
import type { CallRecord } from "../types";

const now = new Date("2026-12-11T12:00:00Z");
const base: CallRecord = {
  ...buildSeed(now).calls[0],
  id: "T-1",
  direction: "outbound",
  status: "initiating",
  startedAt: now.toISOString(),
  ringingAt: null,
  answeredAt: null,
  endedAt: null,
  durationSec: 0,
  answeredByUserId: null,
  failureReason: null,
  recordingStatus: "none",
  wrapupRequired: true,
  wrapupCompletedAt: null,
  outcomeCode: null,
  agentId: "u-ayesha",
};
const at = (sec: number) => new Date(now.getTime() + sec * 1000);

describe("wrap-up validation (§3.4)", () => {
  const ok = { notes: "", nextCallAt: null, needsCustomerLink: false, customerId: "C-1" };

  it("requires an outcome", () => {
    expect(validateWrapUp({ ...ok, outcomeCode: null }, now).outcome).toBeTruthy();
    expect(validateWrapUp({ ...ok, outcomeCode: "busy" }, now)).toEqual({});
  });

  it("requires notes for interested, quote sent, callback and not interested", () => {
    for (const code of ["interested", "quote_sent", "callback", "not_interested"] as const) {
      expect(validateWrapUp({ ...ok, outcomeCode: code, nextCallAt: at(3600).toISOString() }, now).notes).toBeTruthy();
    }
    expect(validateWrapUp({ ...ok, outcomeCode: "connected_info" }, now).notes).toBeUndefined();
  });

  it("requires a future next call date for callback and interested", () => {
    expect(validateWrapUp({ ...ok, outcomeCode: "callback", notes: "x" }, now).nextCallAt).toBeTruthy();
    expect(validateWrapUp({ ...ok, outcomeCode: "interested", notes: "x", nextCallAt: at(-3600).toISOString() }, now).nextCallAt).toBeTruthy();
    expect(validateWrapUp({ ...ok, outcomeCode: "callback", notes: "x", nextCallAt: at(3600).toISOString() }, now)).toEqual({});
  });

  it("requires unknown inbound callers to be linked or created", () => {
    expect(validateWrapUp({ ...ok, outcomeCode: "busy", needsCustomerLink: true, customerId: null }, now).customer).toBeTruthy();
  });

  it("pre-selects outcomes from the system status", () => {
    expect(defaultOutcomeFor({ status: "busy", failureReason: null })).toBe("busy");
    expect(defaultOutcomeFor({ status: "no_answer", failureReason: null })).toBe("no_answer");
    expect(defaultOutcomeFor({ status: "failed", failureReason: "Number unreachable / switched off" })).toBe("switched_off");
    expect(defaultOutcomeFor({ status: "completed", failureReason: null })).toBeNull();
  });
});

describe("call gating (§2.2, §3.1)", () => {
  const g: GateInput = { softphone: "ready", hasActiveCall: false, hasPendingWrapUp: false, wrapUpRequired: true, anySimAvailable: true };

  it("allows a call when everything is ready", () => expect(callBlockedReason(g)).toBeNull());
  it("blocks a second call", () => expect(callBlockedReason({ ...g, hasActiveCall: true })).toBe("You're already on a call"));
  it("blocks until wrap-up is saved", () => expect(callBlockedReason({ ...g, hasPendingWrapUp: true })).toBe("Finish wrap-up first"));
  it("lets the flag relax the wrap-up gate", () => expect(callBlockedReason({ ...g, hasPendingWrapUp: true, wrapUpRequired: false })).toBeNull());
  it("explains missing extension, mic and SIM limits", () => {
    expect(callBlockedReason({ ...g, softphone: "no_extension" })).toMatch(/No extension/);
    expect(callBlockedReason({ ...g, softphone: "mic_blocked" })).toBe("Microphone blocked");
    expect(callBlockedReason({ ...g, anySimAvailable: false })).toBe("Daily call limit reached on all SIMs");
    expect(callBlockedReason({ ...g, softphone: "not_configured" })).toBe("Phone system not configured");
  });
});

describe("status transitions (§4.1, §5.2)", () => {
  it("follows initiating → ringing → answered → completed and stamps times", () => {
    let c = transition(base, "ringing", at(1));
    expect(c.ringingAt).toBe(at(1).toISOString());
    c = transition(c, "answered", at(5), { answeredByUserId: "u-bilal" });
    expect(c.status).toBe("answered");
    expect(c.answeredByUserId).toBe("u-bilal");
    c = transition(c, "completed", at(65));
    expect(c.durationSec).toBe(60);
    expect(c.recordingStatus).toBe("pending");
    expect(needsWrapUp(c)).toBe(true);
  });

  it("records whoever answered an inbound overflow call", () => {
    const inbound = { ...base, direction: "inbound" as const, status: "ringing" as const, agentId: "u-ayesha" };
    expect(transition(inbound, "answered", at(3), { answeredByUserId: "u-bilal" }).answeredByUserId).toBe("u-bilal");
  });

  it("rejects invalid transitions", () => {
    expect(canTransition("completed", "answered")).toBe(false);
    expect(transition({ ...base, status: "completed" }, "ringing", at(1)).status).toBe("completed");
  });

  it("ends a dropped call as failed with zero talk time if never answered", () => {
    const c = transition(transition(base, "ringing", at(1)), "failed", at(4), { failureReason: "Network connection lost" });
    expect(c.status).toBe("failed");
    expect(c.durationSec).toBe(0);
    expect(c.failureReason).toBe("Network connection lost");
  });

  it("does not ask for a wrap-up on an inbound call that rang out untouched", () => {
    const missed = transition({ ...base, direction: "inbound", status: "ringing" }, "no_answer", at(25), { failureReason: "Rang out" });
    expect(needsWrapUp(missed)).toBe(false);
    const declined = transition({ ...base, direction: "inbound", status: "ringing" }, "no_answer", at(5), { failureReason: "Declined by agent" });
    expect(needsWrapUp(declined)).toBe(true);
  });

  it("never blocks on legacy calls from before the wrap-up rule", () => {
    expect(needsWrapUp({ ...base, status: "completed", wrapupRequired: false })).toBe(false);
  });
});
