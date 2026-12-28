import { NextResponse } from "next/server";
import { handleApiError } from "@/lib/errors";
import {
  ACTIVE_BRAND_COOKIE,
  createSupabaseServerClient,
  ROLE_PORTAL_COOKIE,
} from "@/lib/supabase/server";

export async function POST() {
  try {
    const supabase = await createSupabaseServerClient();
    if (supabase) {
      await supabase.auth.signOut();
    }
    const res = NextResponse.json(
      { signedOut: true },
      { headers: { "Cache-Control": "no-store" } },
    );
    res.cookies.delete(ROLE_PORTAL_COOKIE);
    res.cookies.delete(ACTIVE_BRAND_COOKIE);
    return res;
  } catch (error) {
    return handleApiError(error);
  }
}
