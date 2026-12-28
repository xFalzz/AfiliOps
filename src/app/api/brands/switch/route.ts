import { NextResponse } from "next/server";
import { z } from "zod";
import { getBrandById } from "@/db/brand-repository";
import { ApiError, handleApiError } from "@/lib/errors";
import { getDashboardPathForRole } from "@/lib/roles";
import {
  ACTIVE_BRAND_COOKIE,
  requireAuthenticatedActor,
  ROLE_PORTAL_COOKIE,
} from "@/lib/supabase/server";

const SwitchBrandSchema = z.object({
  brandId: z.string().uuid("ID brand tidak valid."),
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
    const parsed = SwitchBrandSchema.safeParse(body);
    if (!parsed.success) {
      throw new ApiError(422, "INVALID_BRAND_ID", "Pilih brand yang valid untuk berpindah ruang kerja.");
    }

    const targetId = parsed.data.brandId;
    const membership = actor.memberships.find(
      (m) => m.brandId === targetId && m.status === "active",
    );

    if (!membership && !actor.isPlatformDeveloper) {
      throw new ApiError(
        403,
        "FORBIDDEN_BRAND_SWITCH",
        "Anda tidak terdaftar sebagai anggota aktif pada brand yang diminta.",
      );
    }

    const targetBrand = membership
      ? {
          id: membership.brandId,
          name: membership.brandName,
          slug: membership.brandSlug,
          niche: membership.brandNiche,
          createdBy: null,
          createdAt: membership.createdAt,
        }
      : await getBrandById(targetId);

    if (!targetBrand) {
      throw new ApiError(404, "BRAND_NOT_FOUND", "Brand tujuan tidak ditemukan.");
    }

    const nextRole = actor.isPlatformDeveloper
      ? "developer"
      : (membership?.role ?? actor.role);
    const redirectTo = actor.isPlatformDeveloper
      ? null
      : getDashboardPathForRole(nextRole);

    const response = NextResponse.json(
      {
        ok: true,
        activeBrand: targetBrand,
        activeRole: nextRole,
        redirectTo,
      },
      { headers: { "Cache-Control": "no-store" } },
    );
    response.cookies.set(ACTIVE_BRAND_COOKIE, targetBrand.id, COOKIE_OPTS);
    response.cookies.set(ROLE_PORTAL_COOKIE, nextRole, COOKIE_OPTS);
    return response;
  } catch (error) {
    return handleApiError(error);
  }
}
