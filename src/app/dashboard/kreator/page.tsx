import { redirect } from "next/navigation";
import { KreatorDashboardApp } from "@/components/KreatorDashboardApp";
import { getDashboardPathForRole } from "@/lib/roles";
import { getAuthenticatedActor } from "@/lib/supabase/server";

export const dynamic = "force-dynamic";

export default async function KreatorDashboardPage() {
  const { actor } = await getAuthenticatedActor();
  if (!actor) {
    redirect("/login?role=kreator");
  }
  if (actor.role !== "kreator" && actor.role !== "developer") {
    redirect(getDashboardPathForRole(actor.role));
  }
  return <KreatorDashboardApp initialUser={actor} />;
}
