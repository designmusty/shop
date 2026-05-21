import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth/options";
import { hasAnyRole, hasRole } from "@/config/roles";
import type { Role } from "@prisma/client";

/**
 * Server-side auth helpers.
 *
 * Use these inside Server Components, Route Handlers, and Server Actions —
 * NOT in middleware (middleware runs on the Edge runtime where Prisma is
 * not available with our current setup; middleware only does cookie-presence
 * checks and forwards deeper authorization to Node-runtime code).
 */

export type SessionUser = {
  id: string;
  email: string;
  name: string | null;
  role: Role;
};

export async function getCurrentUser(): Promise<SessionUser | null> {
  const session = await getServerSession(authOptions);
  if (!session?.user) return null;
  const u = session.user;
  if (!u.id || !u.email || !u.role) return null;
  return {
    id: u.id,
    email: u.email,
    name: u.name ?? null,
    role: u.role,
  };
}

/**
 * Throws if no session. Returns the user otherwise.
 * Intended for routes that MUST have a logged-in user.
 */
export async function requireUser(): Promise<SessionUser> {
  const user = await getCurrentUser();
  if (!user) throw new UnauthorizedError("Authentication required");
  return user;
}

/**
 * Throws if the user lacks the given role. SUPER_ADMIN always passes.
 */
export async function requireRole(role: Role): Promise<SessionUser> {
  const user = await requireUser();
  if (!hasRole(user.role, role)) {
    throw new ForbiddenError(`Role ${role} required`);
  }
  return user;
}

/**
 * Throws if the user holds none of the listed roles. SUPER_ADMIN always passes.
 */
export async function requireAnyRole(roles: readonly Role[]): Promise<SessionUser> {
  const user = await requireUser();
  if (!hasAnyRole(user.role, roles)) {
    throw new ForbiddenError(`One of [${roles.join(", ")}] required`);
  }
  return user;
}

export class UnauthorizedError extends Error {
  readonly status = 401;
  constructor(message = "Unauthorized") {
    super(message);
    this.name = "UnauthorizedError";
  }
}

export class ForbiddenError extends Error {
  readonly status = 403;
  constructor(message = "Forbidden") {
    super(message);
    this.name = "ForbiddenError";
  }
}
