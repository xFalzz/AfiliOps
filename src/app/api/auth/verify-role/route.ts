import { NextResponse } from "next/server";
import { handleApiError } from "@/lib/errors";
import {
  ACTIVE_BRAND_COOKIE,
  requireAuthenticatedActor,
  ROLE_PORTAL_COOKIE,
} from "@/lib/supabase/server";

const COOKIE_OPTS = {
  httpOnly: true,
  sameSite: "lax" as const,
  secure: process.env.NODE_ENV === "production",
  path: "/",
  maxAge: 60 * 60 * 24 * 30,
};

export async function POST() {
  try {
    const { actor } = await requireAuthenticatedActor();
    const res = NextResponse.json(
      {
        verified: true,
        role: actor.role,
        redirectTo: actor.recommendedRedirect,
        activeBrand: actor.activeBrand,
        user: actor,
      },
      { headers: { "Cache-Control": "no-store" } },
    );
    res.cookies.set(ROLE_PORTAL_COOKIE, actor.role, COOKIE_OPTS);
    if (actor.activeBrand) {
      res.cookies.set(ACTIVE_BRAND_COOKIE, actor.activeBrand.id, COOKIE_OPTS);
    }
    return res;
  } catch (error) {
    return handleApiError(error);
  }
}
