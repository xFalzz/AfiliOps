import { NextResponse } from "next/server";
import { z } from "zod";
import {
  getOrCreateBrandInvites,
  regenerateBrandInviteCode,
} from "@/db/brand-repository";
import { ApiError, handleApiError } from "@/lib/errors";
import { requireBrandAccess } from "@/lib/supabase/server";

const RegenerateInviteSchema = z.object({
  targetRole: z.enum(["admin", "kreator"]),
});

export async function GET() {
  try {
    const { actor, brand } = await requireBrandAccess(["owner", "admin"]);
    const invites = await getOrCreateBrandInvites(brand.id, actor.id);
    return NextResponse.json(
      { brand, invites },
      { headers: { "Cache-Control": "no-store" } },
    );
  } catch (error) {
    return handleApiError(error);
  }
}

export async function POST(request: Request) {
  try {
    const { actor, brand } = await requireBrandAccess(["owner"]);
    const body = await request.json();
    const parsed = RegenerateInviteSchema.safeParse(body);
    if (!parsed.success) {
      throw new ApiError(422, "INVALID_ROLE", "Pilih peran undangan: admin atau kreator.");
    }

    const invite = await regenerateBrandInviteCode({
      brandId: brand.id,
      targetRole: parsed.data.targetRole,
      actorUserId: actor.id,
    });
    const invites = await getOrCreateBrandInvites(brand.id, actor.id);

    return NextResponse.json(
      { invite, invites },
      { status: 201, headers: { "Cache-Control": "no-store" } },
    );
  } catch (error) {
    return handleApiError(error);
  }
}
