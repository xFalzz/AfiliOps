import { NextResponse } from "next/server";
import { z } from "zod";
import { redeemBrandInviteCode } from "@/db/brand-repository";
import { ApiError, handleApiError } from "@/lib/errors";
import { getDashboardPathForRole } from "@/lib/roles";
import {
  ACTIVE_BRAND_COOKIE,
  requireAuthenticatedActor,
  ROLE_PORTAL_COOKIE,
} from "@/lib/supabase/server";

const JoinBrandSchema = z.object({
  code: z.string().trim().min(4, "Masukkan kode undangan brand.").max(40),
  creatorHandle: z.string().trim().max(80).optional().nullable(),
});

const COOKIE_OPTS = {
  httpOnly: true,
  sameSite: "lax" as const,
  secure: process.env.NODE_ENV === "production",
  path: "/",
  maxAge: 60 * 60 * 24 * 30,
};

export async function POST(request: Request) {
  try {
    const { actor } = await requireAuthenticatedActor();
    const body = await request.json();
    const parsed = JoinBrandSchema.safeParse(body);
    if (!parsed.success) {
      throw new ApiError(422, "INVALID_CODE", parsed.error.issues[0]?.message ?? "Kode undangan tidak valid.");
    }

    const joined = await redeemBrandInviteCode({
      userId: actor.id,
      code: parsed.data.code,
      creatorHandle: parsed.data.creatorHandle ?? actor.creatorHandle,
      socialAccounts: actor.socialAccounts,
      fallbackDisplayName: actor.displayName,
    });

    const effectiveRole = actor.isPlatformDeveloper ? "developer" : joined.membership.role;
    const response = NextResponse.json(
      {
        ok: true,
        brand: joined.brand,
        membership: joined.membership,
        grantedRole: joined.grantedRole,
        redirectTo: getDashboardPathForRole(joined.membership.role),
      },
      { headers: { "Cache-Control": "no-store" } },
    );
    response.cookies.set(ACTIVE_BRAND_COOKIE, joined.brand.id, COOKIE_OPTS);
    response.cookies.set(ROLE_PORTAL_COOKIE, effectiveRole, COOKIE_OPTS);
    return response;
  } catch (error) {
    return handleApiError(error);
  }
}
