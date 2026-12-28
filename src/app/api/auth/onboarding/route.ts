import { NextResponse } from "next/server";
import { z } from "zod";
import {
  createBrandWithOwner,
  redeemBrandInviteCode,
} from "@/db/brand-repository";
import { updateOwnUserProfile } from "@/db/rbac-repository";
import { ApiError, handleApiError } from "@/lib/errors";
import { getDashboardPathForRole } from "@/lib/roles";
import { sanitizeSocialAccounts, SOCIAL_PLATFORM_IDS } from "@/lib/social-platforms";
import {
  ACTIVE_BRAND_COOKIE,
  requireAuthenticatedActor,
  ROLE_PORTAL_COOKIE,
} from "@/lib/supabase/server";

const COOKIE_OPTS = {
  httpOnly: true,
  sameSite: "lax" as const,
  secure: process.env.NODE_ENV === "production",
  path: "/",
  maxAge: 60 * 60 * 24 * 30,
};

const SocialAccountInputSchema = z.object({
  platform: z.enum(SOCIAL_PLATFORM_IDS),
  username: z.string().trim().min(1).max(160),
});

const OnboardingSchema = z.discriminatedUnion("mode", [
  z.object({
    mode: z.literal("create_brand"),
    fullName: z.string().trim().min(2).max(120).optional(),
    brandName: z.string().trim().min(2, "Nama brand minimal 2 karakter.").max(140),
    niche: z.string().trim().min(2).max(64).default("skincare"),
  }),
  z.object({
    mode: z.literal("join_with_invite"),
    fullName: z.string().trim().min(2).max(120).optional(),
    inviteCode: z.string().trim().min(4, "Masukkan kode undangan yang valid.").max(40),
    creatorHandle: z.string().trim().max(80).optional().nullable(),
    socialAccounts: z.array(SocialAccountInputSchema).max(6).optional(),
  }),
  z.object({
    mode: z.literal("register_kreator"),
    fullName: z.string().trim().min(2).max(120).optional(),
    creatorHandle: z.string().trim().max(80).optional().nullable(),
    socialAccounts: z.array(SocialAccountInputSchema).max(6).optional(),
    inviteCode: z.string().trim().max(40).optional().nullable(),
  }),
]);

export async function POST(request: Request) {
  try {
    const { actor } = await requireAuthenticatedActor();
    const body = await request.json();
    const parsed = OnboardingSchema.safeParse(body);
    if (!parsed.success) {
      throw new ApiError(422, "INVALID_ONBOARDING_INPUT", parsed.error.issues[0]?.message ?? "Data pendaftaran tidak valid.");
    }

    const input = parsed.data;

    if (input.fullName) {
      await updateOwnUserProfile({
        userId: actor.id,
        fullName: input.fullName,
      });
    }

    if (input.mode === "create_brand") {
      const created = await createBrandWithOwner({
        userId: actor.id,
        name: input.brandName,
        niche: input.niche,
      });

      const targetRole = actor.isPlatformDeveloper ? "developer" : "owner";
      const redirectTo = actor.isPlatformDeveloper ? "/dashboard/owner" : "/dashboard/owner";
      const response = NextResponse.json(
        {
          ok: true,
          mode: input.mode,
          role: targetRole,
          brand: created.brand,
          membership: created.membership,
          invites: created.invites,
          redirectTo,
        },
        { status: 201, headers: { "Cache-Control": "no-store" } },
      );
      response.cookies.set(ACTIVE_BRAND_COOKIE, created.brand.id, COOKIE_OPTS);
      response.cookies.set(ROLE_PORTAL_COOKIE, targetRole, COOKIE_OPTS);
      return response;
    }

    if (input.mode === "join_with_invite") {
      const cleanSocials = sanitizeSocialAccounts(input.socialAccounts);
      const primaryHandle = cleanSocials[0]?.handle ?? input.creatorHandle ?? actor.creatorHandle;
      if (cleanSocials.length > 0 || input.creatorHandle) {
        await updateOwnUserProfile({
          userId: actor.id,
          creatorHandle: primaryHandle,
          socialAccounts: cleanSocials.length > 0 ? cleanSocials : undefined,
        });
      }
      const joined = await redeemBrandInviteCode({
        userId: actor.id,
        code: input.inviteCode,
        creatorHandle: primaryHandle,
        socialAccounts: cleanSocials.length > 0 ? cleanSocials : actor.socialAccounts,
        fallbackDisplayName: input.fullName ?? actor.displayName,
      });

      const effectiveRole = actor.isPlatformDeveloper ? "developer" : joined.membership.role;
      const redirectTo = getDashboardPathForRole(joined.membership.role);
      const response = NextResponse.json(
        {
          ok: true,
          mode: input.mode,
          role: effectiveRole,
          grantedRole: joined.grantedRole,
          brand: joined.brand,
          membership: joined.membership,
          redirectTo,
        },
        { headers: { "Cache-Control": "no-store" } },
      );
      response.cookies.set(ACTIVE_BRAND_COOKIE, joined.brand.id, COOKIE_OPTS);
      response.cookies.set(ROLE_PORTAL_COOKIE, effectiveRole, COOKIE_OPTS);
      return response;
    }

    const cleanSocials = sanitizeSocialAccounts(input.socialAccounts);
    const resolvedHandle = cleanSocials[0]?.handle ?? input.creatorHandle?.trim() ?? null;
    if (!resolvedHandle || resolvedHandle.replace(/^@+/, "").length < 2) {
      throw new ApiError(
        422,
        "CREATOR_SOCIAL_REQUIRED",
        "Pilih minimal satu platform sosial media dan isi username kreator Anda.",
      );
    }

    await updateOwnUserProfile({
      userId: actor.id,
      fullName: input.fullName,
      creatorHandle: resolvedHandle,
      socialAccounts: cleanSocials.length > 0 ? cleanSocials : undefined,
    });

    let joinedBrand = null;
    let joinedMembership = null;
    if (input.inviteCode && input.inviteCode.trim().length > 0) {
      const joined = await redeemBrandInviteCode({
        userId: actor.id,
        code: input.inviteCode,
        creatorHandle: resolvedHandle,
        socialAccounts: cleanSocials,
        fallbackDisplayName: input.fullName ?? actor.displayName,
      });
      joinedBrand = joined.brand;
      joinedMembership = joined.membership;
    }

    const effectiveRole = actor.isPlatformDeveloper ? "developer" : "kreator";
    const response = NextResponse.json(
      {
        ok: true,
        mode: input.mode,
        role: effectiveRole,
        brand: joinedBrand,
        membership: joinedMembership,
        redirectTo: "/dashboard/kreator",
      },
      { headers: { "Cache-Control": "no-store" } },
    );
    response.cookies.set(ROLE_PORTAL_COOKIE, effectiveRole, COOKIE_OPTS);
    if (joinedBrand) {
      response.cookies.set(ACTIVE_BRAND_COOKIE, joinedBrand.id, COOKIE_OPTS);
    }
    return response;
  } catch (error) {
    return handleApiError(error);
  }
}
