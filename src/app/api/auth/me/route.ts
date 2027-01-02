import { NextResponse } from "next/server";
import { handleApiError } from "@/lib/errors";
import { getAuthenticatedActor } from "@/lib/supabase/server";

export async function GET() {
  try {
    const { actor, supabaseConfigured } = await getAuthenticatedActor();
    return NextResponse.json(
      {
        authenticated: Boolean(actor),
        supabaseConfigured,
        user: actor,
        activeBrand: actor?.activeBrand ?? null,
        memberships: actor?.memberships ?? [],
        availableBrands: actor?.availableBrands ?? [],
        recommendedRedirect: actor?.recommendedRedirect ?? "/login",
      },
      { headers: { "Cache-Control": "no-store" } },
    );
  } catch (error) {
    return handleApiError(error);
  }
}
