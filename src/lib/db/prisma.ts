import "@/lib/env";
import { PrismaClient } from "@prisma/client";

/**
 * Prisma client singleton.
 *
 * Why: Next.js hot-reload re-executes module code on every save in dev.
 * Without this guard each reload creates a new PrismaClient, exhausting
 * the Postgres connection pool within a few minutes.
 *
 * Production behavior: `globalForPrisma` is never re-evaluated, so a single
 * instance is reused across all requests in a Node.js process.
 */
declare global {
  // eslint-disable-next-line no-var
  var __prisma: PrismaClient | undefined;
}

const prisma =
  global.__prisma ??
  new PrismaClient({
    log:
      process.env.NODE_ENV === "development"
        ? ["query", "error", "warn"]
        : ["error"],
  });

if (process.env.NODE_ENV !== "production") {
  global.__prisma = prisma;
}

export { prisma };
