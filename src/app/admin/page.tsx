import { redirect } from "next/navigation";

/**
 * /admin entry point.
 *
 * We don't have a dashboard yet (per Phase 4 scope rules — no charts, no
 * analytics). Redirect to the stores page, which is the most useful default
 * landing for an operator.
 */
export default function AdminIndexPage() {
  redirect("/admin/stores");
}
