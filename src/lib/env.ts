import { z } from "zod";

/**
 * Environment variable contract.
 *
 * Validated at module-load time. A misconfigured deploy fails fast at startup
 * rather than mid-request. Import this module anywhere it must succeed early
 * (e.g. auth options).
 *
 * Production-only checks live in a `superRefine` block so dev secrets stay
 * permissive while production catches placeholder leaks before traffic.
 */
const baseSchema = z.object({
  DATABASE_URL: z.string().url(),
  DIRECT_URL: z.string().url(),

  NEXTAUTH_SECRET: z
    .string()
    .min(32, "NEXTAUTH_SECRET must be at least 32 characters")
    .refine(
      (s) => !s.toLowerCase().startsWith("replace-me"),
      "NEXTAUTH_SECRET cannot be a placeholder value",
    ),

  NEXTAUTH_URL: z.string().url(),

  NODE_ENV: z
    .enum(["development", "test", "production"])
    .default("development"),
});

/**
 * Detect Next.js build phase. During `next build`, NODE_ENV is forced to
 * "production" even on developer machines, and route handlers are loaded for
 * static analysis. We must NOT apply the production NEXTAUTH_URL hardening
 * during build — the build server may legitimately use a localhost URL.
 *
 * Strict checks fire only at runtime in `phase-production-server` (i.e.
 * `next start` in production), which is the actual deploy target.
 */
const isProductionRuntime =
  process.env.NEXT_PHASE === "phase-production-server" ||
  // Outside of Next (e.g. scripts in production), still apply hardening:
  (process.env.NODE_ENV === "production" && !process.env.NEXT_PHASE);

const schema = baseSchema.superRefine((val, ctx) => {
  if (!isProductionRuntime) return;

  // Production-only hardening: prevent dev-default leaks into a public deploy.
  let url: URL;
  try {
    url = new URL(val.NEXTAUTH_URL);
  } catch {
    ctx.addIssue({
      code: z.ZodIssueCode.custom,
      path: ["NEXTAUTH_URL"],
      message: "NEXTAUTH_URL must be a valid URL",
    });
    return;
  }

  const host = url.hostname.toLowerCase();
  const localHosts = new Set(["localhost", "127.0.0.1", "0.0.0.0", "::1"]);
  if (localHosts.has(host)) {
    ctx.addIssue({
      code: z.ZodIssueCode.custom,
      path: ["NEXTAUTH_URL"],
      message: `NEXTAUTH_URL cannot point to ${host} in production`,
    });
  }

  if (url.protocol !== "https:") {
    ctx.addIssue({
      code: z.ZodIssueCode.custom,
      path: ["NEXTAUTH_URL"],
      message: "NEXTAUTH_URL must use https:// in production",
    });
  }
});

export const env = schema.parse(process.env);
