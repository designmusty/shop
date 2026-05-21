"use client";

import { signIn } from "next-auth/react";
import { useRouter, useSearchParams } from "next/navigation";
import { Suspense, useState } from "react";

/**
 * Login page.
 *
 * Client component because next-auth's signIn() helper is client-side.
 * Posts to the credentials provider and, on success, navigates to the
 * `callbackUrl` query param (defaulting to /admin).
 *
 * Errors are displayed inline. We don't reveal whether the email exists —
 * the server returns a generic "invalid credentials" for any failure mode.
 *
 * Suspense wrapper: useSearchParams forces CSR bailout. Next.js requires
 * a Suspense boundary around any subtree that reads it, otherwise
 * `next build` fails when trying to prerender this page.
 */
function LoginForm() {
  const router = useRouter();
  const params = useSearchParams();
  const callbackUrl = params.get("callbackUrl") ?? "/admin";

  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setSubmitting(true);
    setErrorMessage(null);

    const result = await signIn("credentials", {
      email,
      password,
      redirect: false,
      callbackUrl,
    });

    if (!result) {
      setErrorMessage("Échec de la connexion. Veuillez réessayer.");
      setSubmitting(false);
      return;
    }
    if (result.error) {
      // NextAuth returns "CredentialsSignin" for credentials failures.
      // We surface a stable, non-revealing message.
      setErrorMessage("Adresse e-mail ou mot de passe invalide.");
      setSubmitting(false);
      return;
    }

    // Hard navigation so the new session cookie is picked up by server
    // components on the next page.
    router.push(result.url ?? callbackUrl);
    router.refresh();
  }

  return (
    <main className="flex min-h-screen items-center justify-center bg-neutral-50 px-4">
      <form
        onSubmit={handleSubmit}
        className="w-full max-w-sm space-y-4 rounded-md border border-neutral-200 bg-white p-6 shadow-sm"
      >
        <div>
          <h1 className="text-xl font-semibold">Connexion</h1>
          <p className="mt-1 text-sm text-neutral-600">Administration Swiss Marketplace</p>
        </div>

        <div className="space-y-1">
          <label htmlFor="email" className="text-sm font-medium">
            Adresse e-mail
          </label>
          <input
            id="email"
            type="email"
            autoComplete="email"
            required
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            disabled={submitting}
            className="w-full rounded-md border border-neutral-300 px-3 py-2 text-sm focus:border-neutral-900 focus:outline-none disabled:opacity-50"
          />
        </div>

        <div className="space-y-1">
          <label htmlFor="password" className="text-sm font-medium">
            Mot de passe
          </label>
          <input
            id="password"
            type="password"
            autoComplete="current-password"
            required
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            disabled={submitting}
            className="w-full rounded-md border border-neutral-300 px-3 py-2 text-sm focus:border-neutral-900 focus:outline-none disabled:opacity-50"
          />
        </div>

        {errorMessage !== null && (
          <div
            role="alert"
            className="rounded-md border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700"
          >
            {errorMessage}
          </div>
        )}

        <button
          type="submit"
          disabled={submitting}
          className="w-full rounded-md bg-neutral-900 px-3 py-2 text-sm font-medium text-white hover:bg-neutral-800 disabled:cursor-not-allowed disabled:opacity-50"
        >
          {submitting ? "Connexion en cours…" : "Se connecter"}
        </button>
      </form>
    </main>
  );
}

export default function LoginPage() {
  return (
    <Suspense fallback={null}>
      <LoginForm />
    </Suspense>
  );
}
