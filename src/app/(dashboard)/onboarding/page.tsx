import { redirect } from "next/navigation";
import { OnboardingView } from "@/components/OnboardingView";
import { getAuthenticatedActor } from "@/lib/supabase/server";

export const dynamic = "force-dynamic";

export default async function OnboardingPage() {
  const { actor } = await getAuthenticatedActor();
  if (!actor) {
    redirect("/login");
  }
  return <OnboardingView user={actor} />;
}
