import { NextResponse } from "next/server";
import { z } from "zod";
import { ApiError, handleApiError } from "@/lib/errors";
import { APP_ROLES, getDashboardPathForRole, ROLE_META } from "@/lib/roles";
import { requireAuthenticatedActor, ROLE_PORTAL_COOKIE } from "@/lib/supabase/server";

const verifyRoleSchema = z.object({
  expectedRole: z.enum(APP_ROLES),
});

export async function POST(request: Request) {
  try {
    const { actor, supabase } = await requireAuthenticatedActor();
    const parsed = verifyRoleSchema.parse(await request.json());

    const isDeveloperTesting = actor.role === "developer";
    if (actor.role !== parsed.expectedRole && !isDeveloperTesting) {
      await supabase.auth.signOut();
      const res = NextResponse.json(
        {
          code: "ROLE_PORTAL_MISMATCH",
          message: `Akun ini terdaftar sebagai ${ROLE_META[actor.role].label}, bukan ${ROLE_META[parsed.expectedRole].label}. Silakan pilih portal masuk ${ROLE_META[actor.role].label}.`,
          actualRole: actor.role,
          expectedRole: parsed.expectedRole,
        },
        { status: 403, headers: { "Cache-Control": "no-store" } },
      );
      res.cookies.delete(ROLE_PORTAL_COOKIE);
      return res;
    }

    const targetRole = isDeveloperTesting ? parsed.expectedRole : actor.role;
    const res = NextResponse.json(
      {
        verified: true,
        role: actor.role,
        portalRole: targetRole,
        redirectTo: getDashboardPathForRole(targetRole),
        user: actor,
      },
      { headers: { "Cache-Control": "no-store" } },
    );

    res.cookies.set(ROLE_PORTAL_COOKIE, targetRole, {
      httpOnly: true,
      sameSite: "lax",
      secure: process.env.NODE_ENV === "production",
      path: "/",
      maxAge: 60 * 60 * 24 * 7,
    });

    return res;
  } catch (error) {
    if (error instanceof ApiError) return handleApiError(error);
    return handleApiError(error);
  }
}
