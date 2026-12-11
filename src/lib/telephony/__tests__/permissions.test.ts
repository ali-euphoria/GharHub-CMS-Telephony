import { describe, expect, it } from "vitest";
import { buildSeed, USERS } from "../seed";
import { canAccessRecordings, canAdminTelephony, canUseTelephony, canViewCall, scopeCalls } from "../permissions";
import type { User } from "../types";

const user = (id: string) => USERS.find((u) => u.id === id) as User;
const { calls } = buildSeed(new Date("2026-12-11T12:00:00Z"));

describe("role permissions (§1)", () => {
  it("hides telephony from creators", () => {
    expect(canUseTelephony("creator")).toBe(false);
    expect(scopeCalls(calls, user("u-hamza"))).toEqual([]);
  });

  it("limits recordings and admin to managers and admins", () => {
    expect(canAccessRecordings("sales_agent")).toBe(false);
    expect(canAccessRecordings("manager")).toBe(true);
    expect(canAccessRecordings("super_admin")).toBe(true);
    expect(canAdminTelephony("sales_agent")).toBe(false);
    expect(canAdminTelephony("admin")).toBe(true);
  });

  it("gives sales agents only their own calls", () => {
    const ayesha = user("u-ayesha");
    const mine = scopeCalls(calls, ayesha);
    expect(mine.length).toBeGreaterThan(0);
    expect(mine.every((c) => c.agentId === ayesha.id || c.answeredByUserId === ayesha.id)).toBe(true);
    expect(mine.length).toBeLessThan(calls.length);
  });

  it("ignores an agent's attempt to request another agent's calls", () => {
    const ayesha = user("u-ayesha");
    const tried = scopeCalls(calls, ayesha, "u-bilal");
    expect(tried).toEqual(scopeCalls(calls, ayesha));
    expect(tried.some((c) => c.agentId === "u-bilal" && c.answeredByUserId !== ayesha.id)).toBe(false);
  });

  it("lets managers see all calls and filter by agent", () => {
    const sana = user("u-sana");
    expect(scopeCalls(calls, sana)).toHaveLength(calls.length);
    const bilal = scopeCalls(calls, sana, "u-bilal");
    expect(bilal.every((c) => c.agentId === "u-bilal" || c.answeredByUserId === "u-bilal")).toBe(true);
  });

  it("blocks opening another agent's call detail", () => {
    const other = calls.find((c) => c.agentId === "u-bilal" && c.answeredByUserId !== "u-ayesha")!;
    expect(canViewCall(other, user("u-ayesha"))).toBe(false);
    expect(canViewCall(other, user("u-sana"))).toBe(true);
  });

  it("counts an overflow call as the answering agent's own", () => {
    const overflow = calls.find((c) => c.isOverflow)!;
    expect(overflow).toBeDefined();
    expect(canViewCall(overflow, user(overflow.answeredByUserId!))).toBe(true);
  });
});
