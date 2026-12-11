import { describe, expect, it } from "vitest";
import { buildSeed, USERS } from "../seed";
import { canSkipWrapUp, defaultOutcomeFor, needsWrapUp, normalizeDialed, phoneKey, transferTargets, validateWrapUp } from "../rules";
import type { CallRecord } from "../types";

const now = new Date("2026-12-11T12:00:00Z");
const seed = buildSeed(now);
const ended: CallRecord = {
  ...seed.calls[0],
  id: "T-9",
  status: "completed",
  answeredAt: now.toISOString(),
  endedAt: now.toISOString(),
  wrapupRequired: true,
  wrapupCompletedAt: null,
  wrapupSkippedAt: null,
  outcomeCode: null,
  source: null,
  failureReason: null,
  transferredToUserId: null,
  transferredFromUserId: null,
};

describe("dial pad numbers", () => {
  it("formats Pakistani mobiles typed in any common way", () => {
    for (const typed of ["03001234567", "0300 1234567", "+923001234567", "923001234567", "+92 300 123-4567"]) {
      expect(normalizeDialed(typed)).toMatchObject({ display: "+92 300 1234567", valid: true });
    }
  });

  it("formats landlines and rejects short or partial numbers", () => {
    expect(normalizeDialed("0512345678")).toMatchObject({ display: "+92 51 2345678", valid: true });
    expect(normalizeDialed("0300").valid).toBe(false);
    expect(normalizeDialed("*123#").valid).toBe(false);
  });

  it("matches stored numbers however they were typed", () => {
    expect(phoneKey("+92 300 1234567")).toBe(phoneKey("03001234567"));
  });
});

describe("wrap-up skip for dial-pad calls", () => {
  it("only dial-pad calls can be skipped", () => {
    expect(canSkipWrapUp({ source: "dialer" })).toBe(true);
    expect(canSkipWrapUp({ source: "customer_page" })).toBe(false);
  });

  it("a skipped call no longer blocks the agent", () => {
    expect(needsWrapUp({ ...ended, source: "dialer" })).toBe(true);
    expect(needsWrapUp({ ...ended, source: "dialer", wrapupSkippedAt: now.toISOString() })).toBe(false);
  });
});

describe("transfers", () => {
  it("offers everyone with telephony except me, available first, creators excluded", () => {
    const list = transferTargets(USERS, seed.extensions, { "u-sana": "ready", "u-ali": "ready", "u-bilal": "on_call" }, "u-ayesha");
    const ids = list.map((x) => x.user.id);
    expect(ids).not.toContain("u-ayesha");
    expect(ids).not.toContain("u-hamza");
    expect(list.filter((x) => x.available).map((x) => x.user.id).sort()).toEqual(["u-ali", "u-sana"]);
    expect(list.at(-1)?.presence).toBe("no_extension");
    expect(list.find((x) => x.user.id === "u-bilal")?.available).toBe(false);
  });

  it("the handing-over agent's wrap-up defaults to Transferred and needs a reason", () => {
    const mine = { ...ended, transferredToUserId: "u-sana" };
    expect(defaultOutcomeFor(mine)).toBe("transferred");
    expect(validateWrapUp({ outcomeCode: "transferred", notes: "", nextCallAt: null, needsCustomerLink: false, customerId: "C-1" }, now).notes).toBeTruthy();
  });

  it("an incoming transfer nobody picked up needs no wrap-up; an answered one does", () => {
    const leg = { ...ended, transferredFromUserId: "u-ayesha", direction: "inbound" as const };
    expect(needsWrapUp({ ...leg, status: "no_answer", answeredAt: null })).toBe(false);
    expect(needsWrapUp(leg)).toBe(true);
  });
});
