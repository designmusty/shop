import "@/lib/env";
import type { NextAuthOptions } from "next-auth";
import { PrismaAdapter } from "@next-auth/prisma-adapter";
import CredentialsProvider from "next-auth/providers/credentials";
import bcrypt from "bcryptjs";
import { prisma } from "@/lib/db/prisma";
import { createRateLimiter } from "@/lib/rate-limit";
import { getClientIp } from "@/lib/security/client-ip";
import type { Role } from "@prisma/client";

/**
 * Two-layer login rate limiting.
 *
 * Why two layers, not a composite (email|ip) key:
 *   A composite key resets the counter on every fresh (email, ip) pair, so
 *   an attacker rotating either dimension defeats the limit trivially.
 *   Two independent limiters force the attacker to slow down on BOTH axes:
 *     - emailLimiter catches credential stuffing against one known account
 *       from many IPs (e.g. botnet).
 *     - ipLimiter catches enumeration / password spraying from one IP across
 *       many emails (cheaper, more common attack).
 *
 * Tuning:
 *   - emailLimiter: 10 / 15 min. A real user who forgot their password is
 *     unlikely to exceed this. Reset on successful login so the user is not
 *     penalised for their own prior failures.
 *   - ipLimiter: 60 / 15 min. Allows a household NAT or office (multiple
 *     users behind one IP) to log in normally, but caps spray attacks.
 *
 * Both limiters return the same `null` response on overflow — no information
 * disclosure about which limit was hit (or even that a limit exists).
 *
 * ⚠️  Single-instance only. Replace with Upstash Redis or equivalent before
 *     horizontal scaling. Public interface (RateLimiter) is stable, so the
 *     swap is a one-file change.
 */
const emailLimiter = createRateLimiter({
  max: 10,
  windowMs: 15 * 60 * 1000,
});

const ipLimiter = createRateLimiter({
  max: 60,
  windowMs: 15 * 60 * 1000,
});

/**
 * Auth.js v4 (NextAuth) configuration.
 *
 * JWT session strategy:
 * - Compatible with CredentialsProvider (DB sessions require an OAuth flow
 *   to populate the Session table; Credentials provider doesn't write one).
 * - Fast: no DB lookup on every request — the JWT carries id and role.
 * - PrismaAdapter is still attached because we use it for the User and
 *   Account tables (e.g. future OAuth providers); it just doesn't manage
 *   the session lifecycle.
 */
export const authOptions: NextAuthOptions = {
  adapter: PrismaAdapter(prisma),

  session: {
    strategy: "jwt",
    maxAge: 30 * 24 * 60 * 60, // 30 days
    updateAge: 24 * 60 * 60, // refresh once per day
  },

  pages: {
    signIn: "/login",
    error: "/login",
  },

  providers: [
    CredentialsProvider({
      name: "credentials",

      credentials: {
        email: {
          label: "Email",
          type: "email",
        },

        password: {
          label: "Password",
          type: "password",
        },
      },

      async authorize(credentials, req) {
        if (!credentials?.email || !credentials?.password) {
          return null;
        }

        const key = credentials.email.toLowerCase();
        const ip = getClientIp(req?.headers);

        // IP limit FIRST — cheaper check, also stops spray attacks before
        // they touch the DB. Both limiters must pass; identical null
        // response on either failure prevents disclosure of which one tripped.
        const ipLimit = ipLimiter.check(ip);
        if (!ipLimit.success) return null;

        const emailLimit = emailLimiter.check(key);
        if (!emailLimit.success) return null;

        const user = await prisma.user.findUnique({
          where: { email: key },
        });

        // Generic failure for security — no field-level disclosure.
        if (!user || !user.passwordHash || !user.isActive) {
          return null;
        }

        const ok = await bcrypt.compare(
          credentials.password,
          user.passwordHash,
        );

        if (!ok) {
          return null;
        }

        // Reset ONLY the email limiter on success — IP limiter must keep
        // counting to slow down enumeration that happens to include one
        // valid account.
        emailLimiter.reset(key);

        return {
          id: user.id,
          email: user.email,
          name: user.name,
          role: user.role,
        };
      },
    }),
  ],

  callbacks: {
    /**
     * Persist custom fields inside JWT token
     */
    async jwt({ token, user }) {
      if (user) {
        token.id = user.id;
        token.role = user.role;
      }

      return token;
    },

    /**
     * Expose custom fields to the client session
     */
    async session({ session, token }) {
      if (session.user) {
        session.user.id = token.id as string;
        session.user.role = token.role as Role;
      }

      return session;
    },
  },
};
