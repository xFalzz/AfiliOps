import { redirect } from "next/navigation";
import { AfiliOpsDashboardApp } from "@/components/AfiliOpsDashboardApp";
import { getDashboardPathForRole } from "@/lib/roles";
import { getAuthenticatedActor } from "@/lib/supabase/server";

export const dynamic = "force-dynamic";

export default async function OwnerDashboardPage() {
  const { actor } = await getAuthenticatedActor();
  if (!actor) {
    redirect("/login?role=owner");
  }
  if (actor.role !== "owner" && actor.role !== "developer") {
    redirect(getDashboardPathForRole(actor.role));
  }
  return <AfiliOpsDashboardApp initialUser={actor} portalRole="owner" />;
}
