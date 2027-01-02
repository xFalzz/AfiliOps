import { redirect } from "next/navigation";
import { KreatorDashboardApp } from "@/components/KreatorDashboardApp";
import { getAuthenticatedActor } from "@/lib/supabase/server";

export const dynamic = "force-dynamic";

export default async function KreatorDashboardPage() {
  const { actor } = await getAuthenticatedActor();
  if (!actor) {
    redirect("/login");
  }
  const canUseKreator =
    actor.isPlatformDeveloper ||
    actor.role === "kreator" ||
    actor.memberships.some((m) => m.status === "active" && m.role === "kreator");
  if (!canUseKreator) {
    redirect(actor.recommendedRedirect);
  }
  return <KreatorDashboardApp initialUser={actor} />;
}
