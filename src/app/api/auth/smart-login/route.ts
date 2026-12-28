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

    const response = NextResponse.json(
      {
        ok: true,
        role: actor.role,
        isPlatformDeveloper: actor.isPlatformDeveloper,
        redirectTo: actor.recommendedRedirect,
        activeBrand: actor.activeBrand,
        memberships: actor.memberships,
        availableBrands: actor.availableBrands,
        user: actor,
      },
      { headers: { "Cache-Control": "no-store" } },
    );

    response.cookies.set(ROLE_PORTAL_COOKIE, actor.role, COOKIE_OPTS);
    if (actor.activeBrand) {
      response.cookies.set(ACTIVE_BRAND_COOKIE, actor.activeBrand.id, COOKIE_OPTS);
    } else {
      response.cookies.delete(ACTIVE_BRAND_COOKIE);
    }

    return response;
  } catch (error) {
    return handleApiError(error);
  }
}
