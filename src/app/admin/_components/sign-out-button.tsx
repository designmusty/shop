"use client";

import { signOut } from "next-auth/react";

/**
 * Sign-out button.
 *
 * Client component because next-auth's signOut() helper is client-side.
 * Clears the session cookie and redirects to /login.
 *
 * Standalone tiny component so the admin layout can stay a server component.
 */
export function SignOutButton() {
  return (
    <button
      type="button"
      onClick={() => signOut({ callbackUrl: "/login" })}
      className="w-full rounded-md border border-neutral-200 px-2 py-1 text-xs text-neutral-700 hover:bg-neutral-100"
    >
      Se déconnecter
    </button>
  );
}
