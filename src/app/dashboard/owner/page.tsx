import { redirect } from "next/navigation";
import { AfiliOpsDashboardApp } from "@/components/AfiliOpsDashboardApp";
import { getAuthenticatedActor } from "@/lib/supabase/server";

export const dynamic = "force-dynamic";

export default async function OwnerDashboardPage() {
  const { actor } = await getAuthenticatedActor();
  if (!actor) {
    redirect("/login");
  }
  if (!actor.isPlatformDeveloper) {
    const hasOwnerBrand = actor.memberships.some(
      (m) => m.status === "active" && m.role === "owner",
    );
    if (!hasOwnerBrand) {
      redirect(actor.profileRole === "owner" ? "/onboarding" : actor.recommendedRedirect);
    }
  }
  return <AfiliOpsDashboardApp initialUser={actor} portalRole="owner" />;
}
