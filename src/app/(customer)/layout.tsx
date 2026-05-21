import { RoofHeader } from "@/components/layout/RoofHeader";
import { Footer } from "@/components/layout/Footer";

/**
 * Customer-facing layout group.
 *
 * Wraps every page under `src/app/(customer)/` with the RoofHeader and
 * Footer. Route groups (parentheses) do NOT show up in the URL — so the
 * home page at `(customer)/page.tsx` still serves `/`.
 *
 * NOT applied to:
 *   - /admin/*  — has its own layout (sidebar, role gate)
 *   - /login    — bare root layout, no header (keeps the auth flow focused)
 *   - /api/*    — server routes
 */
export default function CustomerLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className="flex min-h-screen flex-col">
      <RoofHeader />
      <main id="main-content" className="flex-1 pt-4">
        {children}
      </main>
      <Footer />
    </div>
  );
}
