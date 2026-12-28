import { NextResponse } from "next/server";
import { getDashboardPathForRole } from "@/lib/roles";
import {
  createSupabaseServerClient,
  getAuthenticatedActor,
  ROLE_PORTAL_COOKIE,
} from "@/lib/supabase/server";

export async function GET(request: Request) {
  const { searchParams, origin } = new URL(request.url);
  const code = searchParams.get("code");

  if (code) {
    const supabase = await createSupabaseServerClient();
    if (supabase) {
      const { error } = await supabase.auth.exchangeCodeForSession(code);
      if (!error) {
        const { actor } = await getAuthenticatedActor();
        const targetPath = actor ? getDashboardPathForRole(actor.role) : "/dashboard";
        const res = NextResponse.redirect(`${origin}${targetPath}`);
        if (actor) {
          res.cookies.set(ROLE_PORTAL_COOKIE, actor.role, {
            httpOnly: true,
            sameSite: "lax",
            secure: process.env.NODE_ENV === "production",
            path: "/",
            maxAge: 60 * 60 * 24 * 7,
          });
        }
        return res;
      }
    }
  }

  return NextResponse.redirect(`${origin}/login?error=auth_callback_failed`);
}
