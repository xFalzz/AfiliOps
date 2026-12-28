import { redirect } from "next/navigation";
import { DeveloperDashboardApp } from "@/components/DeveloperDashboardApp";
import { getDashboardPathForRole } from "@/lib/roles";
import { getAuthenticatedActor } from "@/lib/supabase/server";

export const dynamic = "force-dynamic";

export default async function DeveloperDashboardPage() {
  const { actor } = await getAuthenticatedActor();
  if (!actor) {
    redirect("/login?role=developer");
  }
  if (actor.role !== "developer") {
    redirect(getDashboardPathForRole(actor.role));
  }
  return <DeveloperDashboardApp initialUser={actor} />;
}
