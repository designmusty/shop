import type { Role } from "@prisma/client";
import type { DefaultSession } from "next-auth";

/**
 * Augment NextAuth types so `session.user.role` and `session.user.id`
 * are properly typed everywhere they are used.
 */
declare module "next-auth" {
  interface Session {
    user: {
      id: string;
      role: Role;
    } & DefaultSession["user"];
  }

  // The User returned by the adapter includes our custom columns.
  interface User {
    role: Role;
  }
}
