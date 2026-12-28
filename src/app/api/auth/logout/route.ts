import { NextResponse } from "next/server";
import { handleApiError } from "@/lib/errors";
import {
  ACTIVE_BRAND_COOKIE,
  createSupabaseServerClient,
  ROLE_PORTAL_COOKIE,
} from "@/lib/supabase/server";

export async function POST(request: Request) {
  try {
    let scope: "local" | "global" = "local";
    try {
      const body = (await request.json()) as { scope?: string } | null;
      if (body?.scope === "global") scope = "global";
    } catch {
      // Empty request body defaults to local sign-out.
    }

    const supabase = await createSupabaseServerClient();
    if (supabase) {
      await supabase.auth.signOut({ scope });
    }
    const res = NextResponse.json(
      { signedOut: true, scope },
      { headers: { "Cache-Control": "no-store" } },
    );
    res.cookies.delete(ROLE_PORTAL_COOKIE);
    res.cookies.delete(ACTIVE_BRAND_COOKIE);
    return res;
  } catch (error) {
    return handleApiError(error);
  }
}
