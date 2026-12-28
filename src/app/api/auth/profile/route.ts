import { NextResponse } from "next/server";
import { z } from "zod";
import { updateOwnUserProfile } from "@/db/rbac-repository";
import { handleApiError } from "@/lib/errors";
import { enforceRateLimit } from "@/lib/security";
import { requireAuthenticatedActor } from "@/lib/supabase/server";

const updateProfileSchema = z.object({
  fullName: z.string().trim().min(2).max(120).optional(),
  creatorHandle: z.string().trim().max(80).nullable().optional(),
});

export async function PATCH(request: Request) {
  try {
    enforceRateLimit(request, "profile-update");
    const { actor } = await requireAuthenticatedActor();
    const parsed = updateProfileSchema.parse(await request.json());

    const profile = await updateOwnUserProfile({
      userId: actor.id,
      fullName: parsed.fullName,
      creatorHandle: parsed.creatorHandle,
    });

    return NextResponse.json({ profile }, { headers: { "Cache-Control": "no-store" } });
  } catch (error) {
    return handleApiError(error);
  }
}
