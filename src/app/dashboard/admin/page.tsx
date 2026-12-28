import { redirect } from "next/navigation";
import { AfiliOpsDashboardApp } from "@/components/AfiliOpsDashboardApp";
import { getAuthenticatedActor } from "@/lib/supabase/server";

export const dynamic = "force-dynamic";

export default async function AdminDashboardPage() {
  const { actor } = await getAuthenticatedActor();
  if (!actor) {
    redirect("/login");
  }
  if (!actor.isPlatformDeveloper) {
    const hasAdminAccess = actor.memberships.some(
      (m) => m.status === "active" && (m.role === "admin" || m.role === "owner"),
    );
    if (!hasAdminAccess) {
      redirect(actor.recommendedRedirect);
    }
  }
  return <AfiliOpsDashboardApp initialUser={actor} portalRole="admin" />;
}
