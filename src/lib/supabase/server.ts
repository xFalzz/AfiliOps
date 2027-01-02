import { createServerClient } from "@supabase/ssr";
import type { SupabaseClient, User } from "@supabase/supabase-js";
import { cookies } from "next/headers";
import {
  listAllBrands,
  listUserBrandMemberships,
  resolveActiveBrandFromMemberships,
  resolveSmartPostLoginTarget,
} from "@/db/brand-repository";
import { getOrSyncUserProfile } from "@/db/rbac-repository";
import type { BrandMembershipRecord, BrandRecord, BrandRole } from "@/db/types";
import { getSupabasePublicEnv } from "@/lib/env";
import { ApiError } from "@/lib/errors";
import type {
  NotificationPreferences,
  PayoutAccountInfo,
} from "@/lib/profile-settings";
import { ROLE_META, type AppRole } from "@/lib/roles";
import type { SocialAccountEntry } from "@/lib/social-platforms";

export const ROLE_PORTAL_COOKIE = "afiliops_role_portal";
export const ACTIVE_BRAND_COOKIE = "afiliops_active_brand";

export interface AuthenticatedActor {
  readonly id: string;
  readonly email: string;
  readonly displayName: string;
  readonly role: AppRole;
  readonly profileRole: AppRole;
  readonly isPlatformDeveloper: boolean;
  readonly creatorHandle: string | null;
  readonly socialAccounts: readonly SocialAccountEntry[];
  readonly phone: string | null;
  readonly bio: string;
  readonly avatarUrl: string | null;
  readonly payoutAccount: PayoutAccountInfo | null;
  readonly notificationPreferences: NotificationPreferences;
  readonly timezone: string;
  readonly createdAt: string;
  readonly lastSignInAt: string | null;
  readonly emailConfirmedAt: string | null;
  readonly memberships: readonly BrandMembershipRecord[];
  readonly activeBrand: BrandRecord | null;
  readonly activeBrandRole: BrandRole | null;
  readonly availableBrands: readonly BrandRecord[];
  readonly recommendedRedirect: string;
}

export async function createSupabaseServerClient(): Promise<SupabaseClient | null> {
  const cfg = getSupabasePublicEnv();
  if (!cfg.isConfigured || !cfg.url || !cfg.anonKey) {
    return null;
  }

  const cookieStore = await cookies();
  return createServerClient(cfg.url, cfg.anonKey, {
    cookies: {
      getAll() {
        return cookieStore.getAll();
      },
      setAll(cookiesToSet) {
        try {
          for (const { name, value, options } of cookiesToSet) {
            cookieStore.set(name, value, options);
          }
        } catch {
          // Server Components cannot mutate cookies during render; proxy.ts refreshes sessions.
        }
      },
    },
  });
}

async function resolveVerifiedActor(user: User): Promise<AuthenticatedActor> {
  const metaName =
    typeof user.user_metadata?.full_name === "string" && user.user_metadata.full_name.trim()
      ? user.user_metadata.full_name.trim()
      : typeof user.user_metadata?.name === "string" && user.user_metadata.name.trim()
        ? user.user_metadata.name.trim()
        : null;
  const email = user.email ?? "user@afiliops";
  const fallbackName = metaName ?? email.split("@")[0] ?? email;
  const metaHandle =
    typeof user.user_metadata?.creator_handle === "string"
      ? user.user_metadata.creator_handle
      : null;
  const metaSocialAccounts = user.user_metadata?.social_accounts;

  const [profile, memberships, cookieStore] = await Promise.all([
    getOrSyncUserProfile({
      id: user.id,
      email,
      fallbackName,
      metadataRole: user.user_metadata?.role,
      metadataHandle: metaHandle,
      metadataSocialAccounts: metaSocialAccounts,
    }),
    listUserBrandMemberships(user.id),
    cookies(),
  ]);

  const allBrandsForDeveloper = profile.isPlatformDeveloper ? await listAllBrands() : undefined;
  const requestedBrandId = cookieStore.get(ACTIVE_BRAND_COOKIE)?.value ?? null;

  const { activeBrand, activeMembership } = resolveActiveBrandFromMemberships({
    memberships,
    requestedBrandId,
    isPlatformDeveloper: profile.isPlatformDeveloper,
    allBrandsForDeveloper,
  });

  const postLogin = resolveSmartPostLoginTarget({
    isPlatformDeveloper: profile.isPlatformDeveloper,
    profileRole: profile.role,
    memberships,
    activeMembership,
  });

  const availableBrands: BrandRecord[] = profile.isPlatformDeveloper
    ? (allBrandsForDeveloper ?? [])
    : memberships
        .filter((m) => m.status === "active")
        .map((m) => ({
          id: m.brandId,
          name: m.brandName,
          slug: m.brandSlug,
          niche: m.brandNiche,
          createdBy: null,
          createdAt: m.createdAt,
        }));

  return {
    id: profile.id,
    email: profile.email,
    displayName: profile.fullName,
    role: postLogin.effectiveRole,
    profileRole: profile.role,
    isPlatformDeveloper: profile.isPlatformDeveloper,
    creatorHandle: profile.creatorHandle,
    socialAccounts: profile.socialAccounts,
    phone: profile.phone,
    bio: profile.bio,
    avatarUrl: profile.avatarUrl,
    payoutAccount: profile.payoutAccount,
    notificationPreferences: profile.notificationPreferences,
    timezone: profile.timezone,
    createdAt: profile.createdAt,
    lastSignInAt: user.last_sign_in_at ?? null,
    emailConfirmedAt: user.email_confirmed_at ?? null,
    memberships,
    activeBrand,
    activeBrandRole: activeMembership?.role ?? null,
    availableBrands,
    recommendedRedirect: postLogin.redirectTo,
  };
}

export async function getAuthenticatedActor(): Promise<{
  readonly actor: AuthenticatedActor | null;
  readonly supabaseConfigured: boolean;
  readonly supabase: SupabaseClient | null;
}> {
  const supabase = await createSupabaseServerClient();
  if (!supabase) {
    return { actor: null, supabaseConfigured: false, supabase: null };
  }
  const { data, error } = await supabase.auth.getUser();
  if (error || !data.user) {
    return { actor: null, supabaseConfigured: true, supabase };
  }
  const actor = await resolveVerifiedActor(data.user);
  return {
    actor,
    supabaseConfigured: true,
    supabase,
  };
}

export async function requireAuthenticatedActor(): Promise<{
  readonly actor: AuthenticatedActor;
  readonly supabase: SupabaseClient;
}> {
  const res = await getAuthenticatedActor();
  if (!res.supabaseConfigured || !res.supabase) {
    throw new ApiError(
      503,
      "AUTH_SERVICE_UNAVAILABLE",
      "Layanan autentikasi belum tersedia. Periksa konfigurasi server.",
    );
  }
  if (!res.actor) {
    throw new ApiError(
      401,
      "UNAUTHORIZED",
      "Sesi masuk tidak ditemukan atau telah berakhir. Silakan masuk kembali.",
    );
  }
  return { actor: res.actor, supabase: res.supabase };
}

export async function requireAuthenticatedRole(
  allowedRoles: readonly AppRole[],
): Promise<{
  readonly actor: AuthenticatedActor;
  readonly supabase: SupabaseClient;
}> {
  const ctx = await requireAuthenticatedActor();
  if (ctx.actor.isPlatformDeveloper && allowedRoles.includes("developer")) {
    return ctx;
  }
  if (!allowedRoles.includes(ctx.actor.role)) {
    const allowedLabels = allowedRoles.map((r) => ROLE_META[r].label).join(" / ");
    throw new ApiError(
      403,
      "FORBIDDEN_ROLE",
      `Akses ditolak. Fitur ini khusus untuk peran ${allowedLabels} (akun Anda: ${ROLE_META[ctx.actor.role].label}).`,
    );
  }
  return ctx;
}

export async function requireBrandAccess(
  allowedRoles: readonly BrandRole[],
  opts?: {
    readonly explicitBrandId?: string | null;
    readonly allowDeveloper?: boolean;
  },
): Promise<{
  readonly actor: AuthenticatedActor;
  readonly supabase: SupabaseClient;
  readonly brand: BrandRecord;
  readonly brandRole: BrandRole;
}> {
  const ctx = await requireAuthenticatedActor();
  const allowDev = opts?.allowDeveloper !== false;
  const targetBrandId = opts?.explicitBrandId?.trim() || ctx.actor.activeBrand?.id || null;

  if (!targetBrandId) {
    throw new ApiError(
      409,
      "BRAND_REQUIRED",
      "Belum ada ruang kerja brand aktif. Buat brand baru atau gabung dengan kode undangan terlebih dahulu.",
    );
  }

  const membership = ctx.actor.memberships.find(
    (m) => m.brandId === targetBrandId && m.status === "active",
  );

  if (membership) {
    if (!allowedRoles.includes(membership.role) && !(ctx.actor.isPlatformDeveloper && allowDev)) {
      const allowedLabels = allowedRoles.map((r) => ROLE_META[r].label).join(" / ");
      throw new ApiError(
        403,
        "FORBIDDEN_BRAND_ROLE",
        `Akses ditolak untuk brand ${membership.brandName}. Fitur ini khusus untuk ${allowedLabels}.`,
      );
    }
    return {
      actor: ctx.actor,
      supabase: ctx.supabase,
      brand: {
        id: membership.brandId,
        name: membership.brandName,
        slug: membership.brandSlug,
        niche: membership.brandNiche,
        createdBy: null,
        createdAt: membership.createdAt,
      },
      brandRole:
        ctx.actor.isPlatformDeveloper && !allowedRoles.includes(membership.role)
          ? "owner"
          : membership.role,
    };
  }

  if (ctx.actor.isPlatformDeveloper && allowDev) {
    const matchedBrand = ctx.actor.availableBrands.find((b) => b.id === targetBrandId);
    if (!matchedBrand) {
      throw new ApiError(404, "BRAND_NOT_FOUND", "Brand yang diminta tidak ditemukan.");
    }
    return {
      actor: ctx.actor,
      supabase: ctx.supabase,
      brand: matchedBrand,
      brandRole: "owner",
    };
  }

  throw new ApiError(
    403,
    "FORBIDDEN_BRAND_ACCESS",
    "Anda tidak terdaftar sebagai anggota aktif pada brand ini.",
  );
}
