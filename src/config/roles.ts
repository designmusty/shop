import { Role } from "@prisma/client";

/**
 * Role configuration.
 *
 * This file is the single source of truth for role-based access logic.
 * The `Role` enum itself lives in Prisma; this file adds the *behavior*
 * (hierarchy, permission checks) that the schema cannot express.
 */

export { Role };

/**
 * Role hierarchy — higher number = more privileged.
 * Used by `hasAtLeast()` to compare roles ordinally.
 *
 * SUPER_ADMIN is intentionally the only role above STORE_OWNER and COURIER —
 * those two are peers (a store owner cannot manage couriers and vice versa).
 *
 * SUPPORT_AGENT (rank 5) sits above CUSTOMER but below operational roles.
 * Support agents read most data and have limited write access (notes,
 * complaint triage), but cannot perform store or courier operations.
 */
const ROLE_RANK: Record<Role, number> = {
  CUSTOMER: 0,
  SUPPORT_AGENT: 5,
  COURIER: 10,
  STORE_OWNER: 10,
  SUPER_ADMIN: 100,
};

/**
 * Returns true if `actual` is at least as privileged as `required` AND
 * either matches `required` exactly or is SUPER_ADMIN.
 *
 * Note: this is NOT a generic >= comparison because STORE_OWNER and COURIER
 * share a rank but are different roles. A courier is not a store owner.
 */
export function hasRole(actual: Role | undefined | null, required: Role): boolean {
  if (!actual) return false;
  if (actual === "SUPER_ADMIN") return true;
  return actual === required;
}

/**
 * Returns true if the user holds any of the listed roles (or SUPER_ADMIN).
 */
export function hasAnyRole(actual: Role | undefined | null, allowed: readonly Role[]): boolean {
  if (!actual) return false;
  if (actual === "SUPER_ADMIN") return true;
  return allowed.includes(actual);
}

/**
 * Privilege rank comparison. Used for UI hints ("you cannot demote yourself").
 * NOT used for authorization — authorization uses `hasRole` / `hasAnyRole`.
 */
export function rankOf(role: Role): number {
  return ROLE_RANK[role];
}

export const ALL_ROLES: readonly Role[] = [
  "SUPER_ADMIN",
  "STORE_OWNER",
  "COURIER",
  "SUPPORT_AGENT",
  "CUSTOMER",
] as const;
