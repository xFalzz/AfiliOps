import { NextResponse } from "next/server";
import { z } from "zod";
import { updateOwnUserProfile } from "@/db/rbac-repository";
import { handleApiError } from "@/lib/errors";
import { enforceRateLimit } from "@/lib/security";
import { sanitizeSocialAccounts, SOCIAL_PLATFORM_IDS } from "@/lib/social-platforms";
import { requireAuthenticatedActor } from "@/lib/supabase/server";

const updateProfileSchema = z.object({
  fullName: z.string().trim().min(2).max(120).optional(),
  creatorHandle: z.string().trim().max(80).nullable().optional(),
  socialAccounts: z
    .array(
      z.object({
        platform: z.enum(SOCIAL_PLATFORM_IDS),
        username: z.string().trim().min(1).max(160),
      }),
    )
    .max(6)
    .optional(),
});

export async function PATCH(request: Request) {
  try {
    enforceRateLimit(request, "profile-update");
    const { actor } = await requireAuthenticatedActor();
    const parsed = updateProfileSchema.parse(await request.json());

    const cleanSocials =
      parsed.socialAccounts !== undefined
        ? sanitizeSocialAccounts(parsed.socialAccounts)
        : undefined;

    const profile = await updateOwnUserProfile({
      userId: actor.id,
      fullName: parsed.fullName,
      creatorHandle: cleanSocials && cleanSocials[0] ? cleanSocials[0].handle : parsed.creatorHandle,
      socialAccounts: cleanSocials,
    });

    return NextResponse.json({ profile }, { headers: { "Cache-Control": "no-store" } });
  } catch (error) {
    return handleApiError(error);
  }
}
