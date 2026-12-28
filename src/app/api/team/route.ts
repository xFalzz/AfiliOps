import { NextResponse } from "next/server";
import { z } from "zod";
import { listAllUserProfiles, updateMemberRole } from "@/db/rbac-repository";
import { handleApiError } from "@/lib/errors";
import { APP_ROLES } from "@/lib/roles";
import { enforceRateLimit } from "@/lib/security";
import { requireAuthenticatedRole } from "@/lib/supabase/server";

const updateRoleSchema = z.object({
  userId: z.string().uuid(),
  role: z.enum(APP_ROLES),
});

export async function GET() {
  try {
    await requireAuthenticatedRole(["owner", "developer"]);
    const members = await listAllUserProfiles();
    return NextResponse.json({ members }, { headers: { "Cache-Control": "no-store" } });
  } catch (error) {
    return handleApiError(error);
  }
}

export async function PATCH(request: Request) {
  try {
    enforceRateLimit(request, "team-role-update");
    const { actor } = await requireAuthenticatedRole(["owner", "developer"]);
    const parsed = updateRoleSchema.parse(await request.json());

    const updated = await updateMemberRole({
      actorId: actor.id,
      targetUserId: parsed.userId,
      nextRole: parsed.role,
    });

    return NextResponse.json({ member: updated }, { headers: { "Cache-Control": "no-store" } });
  } catch (error) {
    return handleApiError(error);
  }
}
