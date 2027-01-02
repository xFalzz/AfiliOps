import { redirect } from "next/navigation";
import { DeveloperDashboardApp } from "@/components/DeveloperDashboardApp";
import { getAuthenticatedActor } from "@/lib/supabase/server";

export const dynamic = "force-dynamic";

export default async function DeveloperDashboardPage() {
  const { actor } = await getAuthenticatedActor();
  if (!actor) {
    redirect("/login");
  }
  if (!actor.isPlatformDeveloper) {
    redirect(actor.recommendedRedirect);
  }
  return <DeveloperDashboardApp initialUser={actor} />;
}
