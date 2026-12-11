// Role rules from §1 of the brief. Every screen and every data query goes through these,
// so the real API can reuse them server-side.

import type { CallRecord, Role, User } from "./types";

export function canUseTelephony(role: Role): boolean {
  return role !== "creator";
}

export function canSeeAllCalls(role: Role): boolean {
  return role === "manager" || role === "admin" || role === "super_admin";
}

/** The one place recording access is decided. Widen it here later. */
export function canAccessRecordings(role: Role): boolean {
  return role === "manager" || role === "admin" || role === "super_admin";
}

export function canAdminTelephony(role: Role): boolean {
  return role === "manager" || role === "admin" || role === "super_admin";
}

export function canExportCalls(role: Role): boolean {
  return canSeeAllCalls(role);
}

/** A sales agent sees calls they placed, were assigned, or answered. */
export function isOwnCall(call: CallRecord, userId: string): boolean {
  return call.agentId === userId || call.answeredByUserId === userId;
}

/**
 * Role scoping applied to every call list. An agent's requested agent filter is ignored:
 * they can never widen the result beyond their own calls.
 */
export function scopeCalls(calls: CallRecord[], user: User, requestedAgentId?: string | null): CallRecord[] {
  if (!canUseTelephony(user.role)) return [];
  if (!canSeeAllCalls(user.role)) return calls.filter((c) => isOwnCall(c, user.id));
  if (requestedAgentId) return calls.filter((c) => isOwnCall(c, requestedAgentId));
  return calls;
}

export function canViewCall(call: CallRecord, user: User): boolean {
  return scopeCalls([call], user).length === 1;
}

export const ROLE_LABEL: Record<Role, string> = {
  sales_agent: "Sales agent",
  manager: "Manager",
  admin: "Admin",
  super_admin: "Super Admin",
  creator: "Creator",
};
