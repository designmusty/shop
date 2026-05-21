import NextAuth from "next-auth";
import { authOptions } from "@/lib/auth/options";

/**
 * NextAuth catch-all route. App Router pattern.
 * GET and POST share the same handler — NextAuth dispatches internally.
 */
const handler = NextAuth(authOptions);

export { handler as GET, handler as POST };
