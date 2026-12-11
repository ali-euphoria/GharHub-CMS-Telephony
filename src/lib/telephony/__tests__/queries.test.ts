import { describe, expect, it } from "vitest";
import { callbacksDue, filterCalls, missedCalls, summarize } from "../queries";
import { buildSeed } from "../seed";

const now = new Date("2026-12-11T15:00:00");
const { calls } = buildSeed(now);

describe("My Calls queries (§3.7)", () => {
  it("filters to today by default", () => {
    const today = filterCalls(calls, { range: "today" }, now);
    const start = new Date(now);
    start.setHours(0, 0, 0, 0);
    expect(today.every((c) => Date.parse(c.startedAt) >= start.getTime())).toBe(true);
  });

  it("lists unhandled missed inbound calls newest first", () => {
    const m = missedCalls(calls);
    expect(m.every((c) => c.direction === "inbound" && c.status === "no_answer" && !c.missedHandledAt)).toBe(true);
    for (let i = 1; i < m.length; i++) expect(Date.parse(m[i - 1].startedAt)).toBeGreaterThanOrEqual(Date.parse(m[i].startedAt));
  });

  it("lists callbacks due today or overdue, one per customer", () => {
    const due = callbacksDue(calls, now);
    const end = new Date(now);
    end.setHours(23, 59, 59, 999);
    expect(due.every((c) => Date.parse(c.nextCallAt!) <= end.getTime())).toBe(true);
    expect(new Set(due.map((c) => c.customerId)).size).toBe(due.length);
  });

  it("computes wrap-up % excluding untouched missed calls", () => {
    const s = summarize(calls, calls, now);
    expect(s.wrapUpPct).not.toBeNull();
    expect(s.wrapUpPct!).toBeGreaterThan(0);
    expect(s.wrapUpPct!).toBeLessThanOrEqual(100);
  });
});
