import { redirect } from "next/navigation";
import { getDashboardPathForRole } from "@/lib/roles";
import { getAuthenticatedActor } from "@/lib/supabase/server";

export const dynamic = "force-dynamic";

export default async function DashboardIndexPage() {
  const { actor } = await getAuthenticatedActor();
  if (!actor) {
    redirect("/login");
  }
  redirect(getDashboardPathForRole(actor.role));
}
