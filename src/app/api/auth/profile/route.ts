import { NextResponse } from "next/server";
import { z } from "zod";
import { updateOwnUserProfile } from "@/db/rbac-repository";
import { ApiError, handleApiError } from "@/lib/errors";
import {
  normalizePhoneNumber,
  sanitizeNotificationPreferences,
  sanitizePayoutAccount,
  sanitizeTimezone,
} from "@/lib/profile-settings";
import { enforceRateLimit } from "@/lib/security";
import { sanitizeSocialAccounts, SOCIAL_PLATFORM_IDS } from "@/lib/social-platforms";
import { requireAuthenticatedActor } from "@/lib/supabase/server";

const payoutAccountSchema = z
  .object({
    method: z.enum(["bank", "ewallet"]),
    provider: z.string().trim().min(2).max(48),
    accountNumber: z.string().trim().min(5).max(32),
    accountHolderName: z.string().trim().min(2).max(120),
  })
  .nullable();

const notificationPreferencesSchema = z.object({
  revisionAlerts: z.boolean(),
  payoutAlerts: z.boolean(),
  applicationAlerts: z.boolean(),
  weeklyDigest: z.boolean(),
});

const updateProfileSchema = z.object({
  fullName: z.string().trim().min(2, "Nama lengkap minimal 2 karakter.").max(120).optional(),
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
  phone: z.string().trim().max(32).nullable().optional(),
  bio: z.string().trim().max(320).optional(),
  payoutAccount: payoutAccountSchema.optional(),
  notificationPreferences: notificationPreferencesSchema.optional(),
  timezone: z.string().trim().max(64).optional(),
});

export async function GET() {
  try {
    const { actor } = await requireAuthenticatedActor();
    return NextResponse.json({ profile: actor }, { headers: { "Cache-Control": "no-store" } });
  } catch (error) {
    return handleApiError(error);
  }
}

export async function PATCH(request: Request) {
  try {
    enforceRateLimit(request, "profile-update");
    const { actor } = await requireAuthenticatedActor();
    const parsed = updateProfileSchema.parse(await request.json());

    let normalizedPhone: string | null | undefined = undefined;
    if (parsed.phone !== undefined) {
      if (!parsed.phone) {
        normalizedPhone = null;
      } else {
        normalizedPhone = normalizePhoneNumber(parsed.phone);
        if (!normalizedPhone) {
          throw new ApiError(
            422,
            "INVALID_PHONE",
            "Format nomor WhatsApp/telepon tidak valid. Gunakan awalan 08 atau +62.",
          );
        }
      }
    }

    const cleanSocials =
      parsed.socialAccounts !== undefined
        ? sanitizeSocialAccounts(parsed.socialAccounts)
        : undefined;

    const cleanPayout =
      parsed.payoutAccount !== undefined
        ? parsed.payoutAccount === null
          ? null
          : sanitizePayoutAccount(parsed.payoutAccount)
        : undefined;

    const profile = await updateOwnUserProfile({
      userId: actor.id,
      fullName: parsed.fullName,
      creatorHandle: cleanSocials && cleanSocials[0] ? cleanSocials[0].handle : parsed.creatorHandle,
      socialAccounts: cleanSocials,
      phone: normalizedPhone,
      bio: parsed.bio,
      payoutAccount: cleanPayout,
      notificationPreferences: parsed.notificationPreferences
        ? sanitizeNotificationPreferences(parsed.notificationPreferences)
        : undefined,
      timezone: parsed.timezone ? sanitizeTimezone(parsed.timezone) : undefined,
    });

    return NextResponse.json({ profile }, { headers: { "Cache-Control": "no-store" } });
  } catch (error) {
    return handleApiError(error);
  }
}
