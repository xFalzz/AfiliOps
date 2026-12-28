import { NextResponse } from "next/server";
import { z } from "zod";
import { createBrandWithOwner } from "@/db/brand-repository";
import { ApiError, handleApiError } from "@/lib/errors";
import {
  ACTIVE_BRAND_COOKIE,
  requireAuthenticatedActor,
  ROLE_PORTAL_COOKIE,
} from "@/lib/supabase/server";

const CreateBrandSchema = z.object({
  name: z.string().trim().min(2, "Nama brand minimal 2 karakter.").max(140),
  niche: z.string().trim().min(2).max(64).default("skincare"),
});

const COOKIE_OPTS = {
  httpOnly: true,
  sameSite: "lax" as const,
  secure: process.env.NODE_ENV === "production",
  path: "/",
  maxAge: 60 * 60 * 24 * 30,
};

export async function GET() {
  try {
    const { actor } = await requireAuthenticatedActor();
    return NextResponse.json(
      {
        activeBrand: actor.activeBrand,
        activeBrandRole: actor.activeBrandRole,
        memberships: actor.memberships,
        availableBrands: actor.availableBrands,
      },
      { headers: { "Cache-Control": "no-store" } },
    );
  } catch (error) {
    return handleApiError(error);
  }
}

export async function POST(request: Request) {
  try {
    const { actor } = await requireAuthenticatedActor();
    const body = await request.json();
    const parsed = CreateBrandSchema.safeParse(body);
    if (!parsed.success) {
      throw new ApiError(422, "INVALID_BRAND", parsed.error.issues[0]?.message ?? "Data brand tidak valid.");
    }

    const created = await createBrandWithOwner({
      userId: actor.id,
      name: parsed.data.name,
      niche: parsed.data.niche,
    });

    const response = NextResponse.json(
      {
        brand: created.brand,
        membership: created.membership,
        invites: created.invites,
      },
      { status: 201, headers: { "Cache-Control": "no-store" } },
    );
    response.cookies.set(ACTIVE_BRAND_COOKIE, created.brand.id, COOKIE_OPTS);
    if (!actor.isPlatformDeveloper) {
      response.cookies.set(ROLE_PORTAL_COOKIE, "owner", COOKIE_OPTS);
    }
    return response;
  } catch (error) {
    return handleApiError(error);
  }
}
