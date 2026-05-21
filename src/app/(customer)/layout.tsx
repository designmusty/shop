import { Navbar } from "@/components/layout/Navbar";
import { Footer } from "@/components/layout/Footer";

/**
 * Customer-facing layout group.
 *
 * Wraps every page under `src/app/(customer)/` with the customer Navbar and
 * Footer. Route groups (parentheses) do NOT show up in the URL — so the
 * home page at `(customer)/page.tsx` still serves `/`.
 *
 * NOT applied to:
 *   - /admin/*  — has its own layout (sidebar, role gate)
 *   - /login    — bare root layout, no Navbar (keeps the auth flow focused)
 *   - /api/*    — server routes
 */
export default function CustomerLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <div className="flex min-h-screen flex-col">
      <Navbar />
      <main className="flex-1">{children}</main>
      <Footer />
    </div>
  );
}
