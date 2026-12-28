import { NextResponse } from "next/server";
import { z } from "zod";
import {
  getOrCreateBrandInvites,
  listBrandApplications,
  listBrandMembers,
  updateBrandMemberRole,
} from "@/db/brand-repository";
import { handleApiError } from "@/lib/errors";
import { enforceRateLimit } from "@/lib/security";
import { requireBrandAccess } from "@/lib/supabase/server";

const updateRoleSchema = z.object({
  userId: z.string().uuid(),
  role: z.enum(["owner", "admin", "kreator"]),
});

export async function GET() {
  try {
    const { actor, brand } = await requireBrandAccess(["owner", "admin"]);
    const [members, invites, applications] = await Promise.all([
      listBrandMembers(brand.id),
      getOrCreateBrandInvites(brand.id, actor.id),
      listBrandApplications(brand.id),
    ]);
    return NextResponse.json(
      { brand, members, invites, applications },
      { headers: { "Cache-Control": "no-store" } },
    );
  } catch (error) {
    return handleApiError(error);
  }
}

export async function PATCH(request: Request) {
  try {
    enforceRateLimit(request, "team-role-update");
    const { brand } = await requireBrandAccess(["owner"]);
    const parsed = updateRoleSchema.parse(await request.json());

    const updated = await updateBrandMemberRole({
      brandId: brand.id,
      targetUserId: parsed.userId,
      nextRole: parsed.role,
    });

    return NextResponse.json({ member: updated }, { headers: { "Cache-Control": "no-store" } });
  } catch (error) {
    return handleApiError(error);
  }
}
