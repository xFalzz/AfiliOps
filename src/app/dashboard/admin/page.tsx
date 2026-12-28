import { redirect } from "next/navigation";
import { AfiliOpsDashboardApp } from "@/components/AfiliOpsDashboardApp";
import { getDashboardPathForRole } from "@/lib/roles";
import { getAuthenticatedActor } from "@/lib/supabase/server";

export const dynamic = "force-dynamic";

export default async function AdminDashboardPage() {
  const { actor } = await getAuthenticatedActor();
  if (!actor) {
    redirect("/login?role=admin");
  }
  if (actor.role !== "admin" && actor.role !== "developer") {
    redirect(getDashboardPathForRole(actor.role));
  }
  return <AfiliOpsDashboardApp initialUser={actor} portalRole="admin" />;
}
