import { randomBytes, randomUUID } from "node:crypto";
import { and, desc, eq, inArray, sql } from "drizzle-orm";
import { getPostgresDb } from "./client";
import {
  auditLogs,
  brandInvites,
  brandMemberships,
  brands,
  campaignApplications,
  campaigns,
  creators,
  userProfiles,
} from "./schema";
import type {
  BrandInviteRecord,
  BrandMembershipRecord,
  BrandRecord,
  BrandRole,
  CampaignApplicationRecord,
  CampaignApplicationStatus,
  RulebookPresetId,
} from "./types";
import { ApiError } from "@/lib/errors";
import type { AppRole } from "@/lib/roles";
import {
  resolveSocialAccountsWithFallback,
  sanitizeSocialAccounts,
  type SocialAccountEntry,
} from "@/lib/social-platforms";
import { getRulebookPreset } from "@/services/compliance/rulebooks";

export interface BrandMemberDetail {
  readonly id: string;
  readonly membershipId: string;
  readonly brandId: string;
  readonly email: string;
  readonly fullName: string;
  readonly role: BrandRole;
  readonly status: "active" | "suspended";
  readonly creatorHandle: string | null;
  readonly socialAccounts: readonly SocialAccountEntry[];
  readonly joinedAt: string;
}

export interface PublicCampaignListing {
  readonly id: string;
  readonly brandId: string;
  readonly brandName: string;
  readonly brandNiche: string;
  readonly name: string;
  readonly niche: string;
  readonly rulebookPreset: RulebookPresetId;
  readonly rulebookName: string;
  readonly briefSummary: string;
  readonly isAlreadyMember: boolean;
  readonly applicationStatus: CampaignApplicationStatus | null;
  readonly createdAt: string;
}

export function normalizeInviteCode(raw: string): string {
  return raw.trim().toUpperCase().replace(/\s+/g, "");
}

export function sanitizePublicSignupRole(raw: unknown): "owner" | "kreator" {
  if (typeof raw === "string" && raw.trim().toLowerCase() === "owner") {
    return "owner";
  }
  return "kreator";
}

export function buildBrandSlug(name: string, idSuffix?: string): string {
  const base = name
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 72);
  const suffix = (idSuffix ?? randomBytes(3).toString("hex")).toLowerCase().slice(0, 8);
  return `${base || "brand"}-${suffix}`;
}

export function generateReadableInviteCode(
  brandSlug: string,
  targetRole: "admin" | "kreator",
): string {
  const prefix =
    brandSlug
      .replace(/[^a-z0-9]/gi, "")
      .toUpperCase()
      .slice(0, 4) || "AFLO";
  const roleTag = targetRole === "admin" ? "ADM" : "KRT";
  const token = randomBytes(3).toString("hex").toUpperCase();
  return `${prefix}-${roleTag}-${token}`;
}

export function resolveActiveBrandFromMemberships(params: {
  readonly memberships: readonly BrandMembershipRecord[];
  readonly requestedBrandId: string | null | undefined;
  readonly isPlatformDeveloper: boolean;
  readonly allBrandsForDeveloper?: readonly BrandRecord[];
}): {
  readonly activeBrand: BrandRecord | null;
  readonly activeMembership: BrandMembershipRecord | null;
  readonly rejectedRequestedBrand: boolean;
} {
  const activeMemberships = params.memberships.filter((m) => m.status === "active");
  const requested = params.requestedBrandId?.trim() || null;

  if (requested) {
    const matchedMembership = activeMemberships.find((m) => m.brandId === requested) ?? null;
    if (matchedMembership) {
      return {
        activeBrand: {
          id: matchedMembership.brandId,
          name: matchedMembership.brandName,
          slug: matchedMembership.brandSlug,
          niche: matchedMembership.brandNiche,
          createdBy: null,
          createdAt: matchedMembership.createdAt,
        },
        activeMembership: matchedMembership,
        rejectedRequestedBrand: false,
      };
    }

    if (params.isPlatformDeveloper && params.allBrandsForDeveloper) {
      const devBrand = params.allBrandsForDeveloper.find((b) => b.id === requested) ?? null;
      if (devBrand) {
        return {
          activeBrand: devBrand,
          activeMembership: null,
          rejectedRequestedBrand: false,
        };
      }
    }
  }

  const prioritized =
    activeMemberships.find((m) => m.role === "owner") ??
    activeMemberships.find((m) => m.role === "admin") ??
    activeMemberships[0] ??
    null;

  if (prioritized) {
    return {
      activeBrand: {
        id: prioritized.brandId,
        name: prioritized.brandName,
        slug: prioritized.brandSlug,
        niche: prioritized.brandNiche,
        createdBy: null,
        createdAt: prioritized.createdAt,
      },
      activeMembership: prioritized,
      rejectedRequestedBrand: Boolean(requested),
    };
  }

  if (params.isPlatformDeveloper && params.allBrandsForDeveloper && params.allBrandsForDeveloper[0]) {
    return {
      activeBrand: params.allBrandsForDeveloper[0],
      activeMembership: null,
      rejectedRequestedBrand: Boolean(requested),
    };
  }

  return {
    activeBrand: null,
    activeMembership: null,
    rejectedRequestedBrand: Boolean(requested),
  };
}

export function resolveSmartPostLoginTarget(params: {
  readonly isPlatformDeveloper: boolean;
  readonly profileRole: AppRole;
  readonly memberships: readonly BrandMembershipRecord[];
  readonly activeMembership: BrandMembershipRecord | null;
}): {
  readonly effectiveRole: AppRole;
  readonly redirectTo: string;
} {
  if (params.isPlatformDeveloper) {
    return { effectiveRole: "developer", redirectTo: "/dashboard/developer" };
  }

  const active = params.memberships.filter((m) => m.status === "active");
  const primaryRole =
    params.activeMembership?.role ??
    active.find((m) => m.role === "owner")?.role ??
    active.find((m) => m.role === "admin")?.role ??
    active[0]?.role ??
    null;

  if (primaryRole === "owner") {
    return { effectiveRole: "owner", redirectTo: "/dashboard/owner" };
  }
  if (primaryRole === "admin") {
    return { effectiveRole: "admin", redirectTo: "/dashboard/admin" };
  }
  if (primaryRole === "kreator") {
    return { effectiveRole: "kreator", redirectTo: "/dashboard/kreator" };
  }

  if (params.profileRole === "owner") {
    return { effectiveRole: "owner", redirectTo: "/onboarding" };
  }

  return { effectiveRole: "kreator", redirectTo: "/dashboard/kreator" };
}

function mapBrand(row: typeof brands.$inferSelect): BrandRecord {
  return {
    id: row.id,
    name: row.name,
    slug: row.slug,
    niche: row.niche,
    createdBy: row.createdBy,
    createdAt: row.createdAt.toISOString(),
  };
}

function mapInvite(row: typeof brandInvites.$inferSelect): BrandInviteRecord {
  return {
    id: row.id,
    brandId: row.brandId,
    code: row.code,
    targetRole: row.targetRole as "admin" | "kreator",
    isActive: row.isActive,
    maxUses: row.maxUses,
    usedCount: row.usedCount,
    expiresAt: row.expiresAt ? row.expiresAt.toISOString() : null,
    createdAt: row.createdAt.toISOString(),
  };
}

function normalizeHandle(raw: string | null | undefined): string | null {
  const trimmed = raw?.trim();
  if (!trimmed) return null;
  return trimmed.startsWith("@") ? trimmed.toLowerCase() : `@${trimmed.toLowerCase()}`;
}

export async function listAllBrands(): Promise<BrandRecord[]> {
  const db = getPostgresDb();
  const rows = await db.select().from(brands).orderBy(desc(brands.createdAt));
  return rows.map(mapBrand);
}

export async function getBrandById(brandId: string): Promise<BrandRecord | null> {
  const db = getPostgresDb();
  const rows = await db.select().from(brands).where(eq(brands.id, brandId)).limit(1);
  return rows[0] ? mapBrand(rows[0]) : null;
}

export async function listUserBrandMemberships(userId: string): Promise<BrandMembershipRecord[]> {
  const db = getPostgresDb();
  const rows = await db
    .select({
      membership: brandMemberships,
      brand: brands,
    })
    .from(brandMemberships)
    .innerJoin(brands, eq(brandMemberships.brandId, brands.id))
    .where(eq(brandMemberships.userId, userId))
    .orderBy(desc(brandMemberships.createdAt));

  return rows.map((r) => ({
    id: r.membership.id,
    brandId: r.brand.id,
    brandName: r.brand.name,
    brandSlug: r.brand.slug,
    brandNiche: r.brand.niche,
    userId: r.membership.userId,
    role: r.membership.role as BrandRole,
    status: r.membership.status as "active" | "suspended",
    createdAt: r.membership.createdAt.toISOString(),
  }));
}

export async function createBrandWithOwner(params: {
  readonly userId: string;
  readonly name: string;
  readonly niche: string;
}): Promise<{
  readonly brand: BrandRecord;
  readonly membership: BrandMembershipRecord;
  readonly invites: readonly BrandInviteRecord[];
}> {
  const cleanName = params.name.trim();
  if (cleanName.length < 2) {
    throw new ApiError(422, "INVALID_BRAND_NAME", "Nama brand minimal 2 karakter.");
  }

  const db = getPostgresDb();
  const id = randomUUID();
  const slug = buildBrandSlug(cleanName, id.slice(0, 6));
  const niche = params.niche.trim() || "skincare";

  return db.transaction(async (tx) => {
    const [brandRow] = await tx
      .insert(brands)
      .values({
        id,
        name: cleanName,
        slug,
        niche,
        createdBy: params.userId,
      })
      .returning();

    const [membershipRow] = await tx
      .insert(brandMemberships)
      .values({
        brandId: brandRow.id,
        userId: params.userId,
        role: "owner",
        status: "active",
      })
      .returning();

    const [adminInvite] = await tx
      .insert(brandInvites)
      .values({
        brandId: brandRow.id,
        code: generateReadableInviteCode(slug, "admin"),
        targetRole: "admin",
        isActive: true,
        createdBy: params.userId,
      })
      .returning();

    const [kreatorInvite] = await tx
      .insert(brandInvites)
      .values({
        brandId: brandRow.id,
        code: generateReadableInviteCode(slug, "kreator"),
        targetRole: "kreator",
        isActive: true,
        createdBy: params.userId,
      })
      .returning();

    // Preserve is_platform_developer role when a developer creates a test brand.
    await tx
      .update(userProfiles)
      .set({ role: "owner", updatedAt: new Date() })
      .where(and(eq(userProfiles.id, params.userId), eq(userProfiles.isPlatformDeveloper, false)));

    const brand = mapBrand(brandRow);
    const membership: BrandMembershipRecord = {
      id: membershipRow.id,
      brandId: brand.id,
      brandName: brand.name,
      brandSlug: brand.slug,
      brandNiche: brand.niche,
      userId: params.userId,
      role: "owner",
      status: "active",
      createdAt: membershipRow.createdAt.toISOString(),
    };

    return {
      brand,
      membership,
      invites: [mapInvite(adminInvite), mapInvite(kreatorInvite)],
    };
  });
}

export async function getOrCreateBrandInvites(
  brandId: string,
  actorUserId: string,
): Promise<BrandInviteRecord[]> {
  const db = getPostgresDb();
  const brand = await getBrandById(brandId);
  if (!brand) {
    throw new ApiError(404, "BRAND_NOT_FOUND", "Brand tidak ditemukan.");
  }

  const existing = await db
    .select()
    .from(brandInvites)
    .where(and(eq(brandInvites.brandId, brandId), eq(brandInvites.isActive, true)))
    .orderBy(desc(brandInvites.createdAt));

  const result: BrandInviteRecord[] = [];
  for (const role of ["admin", "kreator"] as const) {
    const found = existing.find((item) => item.targetRole === role);
    if (found) {
      result.push(mapInvite(found));
    } else {
      const [created] = await db
        .insert(brandInvites)
        .values({
          brandId,
          code: generateReadableInviteCode(brand.slug, role),
          targetRole: role,
          isActive: true,
          createdBy: actorUserId,
        })
        .returning();
      result.push(mapInvite(created));
    }
  }

  return result;
}

export async function regenerateBrandInviteCode(params: {
  readonly brandId: string;
  readonly targetRole: "admin" | "kreator";
  readonly actorUserId: string;
}): Promise<BrandInviteRecord> {
  const db = getPostgresDb();
  const brand = await getBrandById(params.brandId);
  if (!brand) {
    throw new ApiError(404, "BRAND_NOT_FOUND", "Brand tidak ditemukan.");
  }

  return db.transaction(async (tx) => {
    await tx
      .update(brandInvites)
      .set({ isActive: false })
      .where(
        and(
          eq(brandInvites.brandId, params.brandId),
          eq(brandInvites.targetRole, params.targetRole),
          eq(brandInvites.isActive, true),
        ),
      );

    const [created] = await tx
      .insert(brandInvites)
      .values({
        brandId: params.brandId,
        code: generateReadableInviteCode(brand.slug, params.targetRole),
        targetRole: params.targetRole,
        isActive: true,
        createdBy: params.actorUserId,
      })
      .returning();

    return mapInvite(created);
  });
}

async function ensureCreatorInBrandTx(
  tx: Parameters<Parameters<ReturnType<typeof getPostgresDb>["transaction"]>[0]>[0],
  params: {
    readonly brandId: string;
    readonly userId: string;
    readonly handle: string;
    readonly displayName: string;
    readonly socialAccounts?: readonly SocialAccountEntry[];
  },
): Promise<void> {
  const cleanSocials = sanitizeSocialAccounts(params.socialAccounts);
  const normalized =
    cleanSocials[0]?.handle ??
    normalizeHandle(params.handle) ??
    `@kreator.${params.userId.slice(0, 6)}`;
  const primaryPlatform = cleanSocials[0]?.platform ?? "tiktok_shop";
  const effectiveSocials = resolveSocialAccountsWithFallback(
    cleanSocials,
    primaryPlatform,
    normalized,
  );

  const existing = await tx
    .select()
    .from(creators)
    .where(and(eq(creators.brandId, params.brandId), sql`lower(${creators.handle}) = ${normalized}`))
    .limit(1);

  if (existing[0]) {
    const patch: Partial<typeof creators.$inferInsert> = {};
    if (!existing[0].userId) patch.userId = params.userId;
    if (cleanSocials.length > 0) {
      patch.socialAccounts = effectiveSocials;
      patch.platform = primaryPlatform;
    }
    if (Object.keys(patch).length > 0) {
      await tx.update(creators).set(patch).where(eq(creators.id, existing[0].id));
    }
    return;
  }

  const initials =
    params.displayName
      .split(/\s+/)
      .filter(Boolean)
      .slice(0, 2)
      .map((s) => s[0]?.toUpperCase() ?? "")
      .join("")
      .slice(0, 4) || "KR";

  await tx.insert(creators).values({
    brandId: params.brandId,
    ownerId: params.userId,
    userId: params.userId,
    handle: normalized,
    displayName: params.displayName,
    initials,
    tier: "Kreator & Afiliator",
    platform: primaryPlatform,
    socialAccounts: effectiveSocials,
    defaultBaseFeeIdr: 0n,
    defaultCommissionBps: 1000,
  });
}

export async function redeemBrandInviteCode(params: {
  readonly userId: string;
  readonly code: string;
  readonly creatorHandle?: string | null;
  readonly socialAccounts?: readonly SocialAccountEntry[];
  readonly fallbackDisplayName?: string;
}): Promise<{
  readonly brand: BrandRecord;
  readonly membership: BrandMembershipRecord;
  readonly grantedRole: "admin" | "kreator";
}> {
  const cleanCode = normalizeInviteCode(params.code);
  if (cleanCode.length < 4) {
    throw new ApiError(422, "INVALID_INVITE_CODE", "Kode undangan tidak valid.");
  }

  const db = getPostgresDb();
  const rows = await db
    .select({
      invite: brandInvites,
      brand: brands,
    })
    .from(brandInvites)
    .innerJoin(brands, eq(brandInvites.brandId, brands.id))
    .where(and(sql`upper(${brandInvites.code}) = ${cleanCode}`, eq(brandInvites.isActive, true)))
    .limit(1);

  const found = rows[0];
  if (!found) {
    throw new ApiError(
      404,
      "INVITE_NOT_FOUND",
      "Kode undangan tidak ditemukan atau sudah tidak aktif. Minta kode terbaru kepada pemilik brand.",
    );
  }

  if (found.invite.expiresAt && found.invite.expiresAt.getTime() < Date.now()) {
    throw new ApiError(410, "INVITE_EXPIRED", "Kode undangan ini sudah kedaluwarsa.");
  }

  if (found.invite.maxUses !== null && found.invite.usedCount >= found.invite.maxUses) {
    throw new ApiError(410, "INVITE_LIMIT_REACHED", "Kuota pemakaian kode undangan ini sudah habis.");
  }

  const targetRole = found.invite.targetRole as "admin" | "kreator";

  return db.transaction(async (tx) => {
    const [profile] = await tx
      .select()
      .from(userProfiles)
      .where(eq(userProfiles.id, params.userId))
      .limit(1);

    const existingMembershipRows = await tx
      .select()
      .from(brandMemberships)
      .where(
        and(
          eq(brandMemberships.brandId, found.brand.id),
          eq(brandMemberships.userId, params.userId),
        ),
      )
      .limit(1);

    let membershipRow = existingMembershipRows[0];
    if (membershipRow) {
      // Never downgrade an existing owner to admin/kreator when redeeming an invite.
      const nextRole: BrandRole =
        membershipRow.role === "owner"
          ? "owner"
          : membershipRow.role === "admin" && targetRole === "kreator"
            ? "admin"
            : targetRole;
      const [updated] = await tx
        .update(brandMemberships)
        .set({ role: nextRole, status: "active" })
        .where(eq(brandMemberships.id, membershipRow.id))
        .returning();
      membershipRow = updated;
    } else {
      const [inserted] = await tx
        .insert(brandMemberships)
        .values({
          brandId: found.brand.id,
          userId: params.userId,
          role: targetRole,
          status: "active",
        })
        .returning();
      membershipRow = inserted;

      await tx
        .update(brandInvites)
        .set({ usedCount: sql`${brandInvites.usedCount} + 1` })
        .where(eq(brandInvites.id, found.invite.id));
    }

    const mergedSocials = sanitizeSocialAccounts(
      params.socialAccounts && params.socialAccounts.length > 0
        ? params.socialAccounts
        : profile?.socialAccounts,
    );

    const resolvedHandle =
      mergedSocials[0]?.handle ??
      normalizeHandle(params.creatorHandle) ??
      normalizeHandle(profile?.creatorHandle) ??
      `@${(profile?.email.split("@")[0] ?? "kreator").replace(/[^a-z0-9._-]/gi, "").toLowerCase()}`;

    if (targetRole === "kreator") {
      await ensureCreatorInBrandTx(tx, {
        brandId: found.brand.id,
        userId: params.userId,
        handle: resolvedHandle,
        displayName: profile?.fullName || params.fallbackDisplayName || "Kreator",
        socialAccounts: mergedSocials,
      });
    }

    if (profile && !profile.isPlatformDeveloper) {
      const nextProfileUpdates: Partial<typeof userProfiles.$inferInsert> = {
        updatedAt: new Date(),
      };
      if (targetRole === "admin" && profile.role !== "owner") {
        nextProfileUpdates.role = "admin";
      } else if (targetRole === "kreator" && profile.role !== "owner" && profile.role !== "admin") {
        nextProfileUpdates.role = "kreator";
      }
      if (targetRole === "kreator" && !profile.creatorHandle) {
        nextProfileUpdates.creatorHandle = resolvedHandle;
      }
      if (mergedSocials.length > 0) {
        nextProfileUpdates.socialAccounts = mergedSocials;
      }
      await tx.update(userProfiles).set(nextProfileUpdates).where(eq(userProfiles.id, params.userId));
    }

    const brand = mapBrand(found.brand);
    const membership: BrandMembershipRecord = {
      id: membershipRow.id,
      brandId: brand.id,
      brandName: brand.name,
      brandSlug: brand.slug,
      brandNiche: brand.niche,
      userId: params.userId,
      role: membershipRow.role as BrandRole,
      status: membershipRow.status as "active" | "suspended",
      createdAt: membershipRow.createdAt.toISOString(),
    };

    return { brand, membership, grantedRole: targetRole };
  });
}

export async function listBrandMembers(brandId: string): Promise<BrandMemberDetail[]> {
  const db = getPostgresDb();
  const rows = await db
    .select({
      membership: brandMemberships,
      profile: userProfiles,
    })
    .from(brandMemberships)
    .innerJoin(userProfiles, eq(brandMemberships.userId, userProfiles.id))
    .where(eq(brandMemberships.brandId, brandId))
    .orderBy(desc(brandMemberships.createdAt));

  return rows.map((r) => ({
    id: r.profile.id,
    membershipId: r.membership.id,
    brandId: r.membership.brandId,
    email: r.profile.email,
    fullName: r.profile.fullName,
    role: r.membership.role as BrandRole,
    status: r.membership.status as "active" | "suspended",
    creatorHandle: r.profile.creatorHandle,
    socialAccounts: resolveSocialAccountsWithFallback(
      r.profile.socialAccounts,
      "tiktok_shop",
      r.profile.creatorHandle,
    ),
    joinedAt: r.membership.createdAt.toISOString(),
  }));
}

export async function updateBrandMemberRole(params: {
  readonly brandId: string;
  readonly targetUserId: string;
  readonly nextRole: BrandRole;
}): Promise<BrandMemberDetail> {
  const db = getPostgresDb();
  const existingRows = await db
    .select({
      membership: brandMemberships,
      profile: userProfiles,
    })
    .from(brandMemberships)
    .innerJoin(userProfiles, eq(brandMemberships.userId, userProfiles.id))
    .where(
      and(
        eq(brandMemberships.brandId, params.brandId),
        eq(brandMemberships.userId, params.targetUserId),
      ),
    )
    .limit(1);

  const target = existingRows[0];
  if (!target) {
    throw new ApiError(404, "MEMBER_NOT_FOUND", "Anggota tidak ditemukan pada brand ini.");
  }

  if (target.membership.role === "owner" && params.nextRole !== "owner") {
    const owners = await db
      .select({ id: brandMemberships.id })
      .from(brandMemberships)
      .where(
        and(
          eq(brandMemberships.brandId, params.brandId),
          eq(brandMemberships.role, "owner"),
          eq(brandMemberships.status, "active"),
        ),
      );
    if (owners.length <= 1) {
      throw new ApiError(
        409,
        "LAST_BRAND_OWNER_REQUIRED",
        "Minimal harus ada satu Owner aktif pada brand ini.",
      );
    }
  }

  const [updated] = await db
    .update(brandMemberships)
    .set({ role: params.nextRole })
    .where(eq(brandMemberships.id, target.membership.id))
    .returning();

  return {
    id: target.profile.id,
    membershipId: updated.id,
    brandId: updated.brandId,
    email: target.profile.email,
    fullName: target.profile.fullName,
    role: updated.role as BrandRole,
    status: updated.status as "active" | "suspended",
    creatorHandle: target.profile.creatorHandle,
    socialAccounts: resolveSocialAccountsWithFallback(
      target.profile.socialAccounts,
      "tiktok_shop",
      target.profile.creatorHandle,
    ),
    joinedAt: updated.createdAt.toISOString(),
  };
}

export async function listPublicCampaignsForCreator(
  userId: string,
): Promise<PublicCampaignListing[]> {
  const db = getPostgresDb();
  const [publicRows, memberships, applications] = await Promise.all([
    db
      .select({
        campaign: campaigns,
        brand: brands,
      })
      .from(campaigns)
      .innerJoin(brands, eq(campaigns.brandId, brands.id))
      .where(eq(campaigns.isPublic, true))
      .orderBy(desc(campaigns.createdAt)),
    db
      .select({ brandId: brandMemberships.brandId })
      .from(brandMemberships)
      .where(and(eq(brandMemberships.userId, userId), eq(brandMemberships.status, "active"))),
    db
      .select({
        campaignId: campaignApplications.campaignId,
        status: campaignApplications.status,
      })
      .from(campaignApplications)
      .where(eq(campaignApplications.userId, userId)),
  ]);

  const memberBrandSet = new Set(memberships.map((m) => m.brandId));
  const appByCampaign = new Map(
    applications.map((a) => [a.campaignId, a.status as CampaignApplicationStatus]),
  );

  return publicRows.map((row) => {
    const preset = getRulebookPreset(row.campaign.rulebookPreset as RulebookPresetId);
    return {
      id: row.campaign.id,
      brandId: row.brand.id,
      brandName: row.brand.name,
      brandNiche: row.brand.niche,
      name: row.campaign.name,
      niche: row.campaign.niche,
      rulebookPreset: row.campaign.rulebookPreset as RulebookPresetId,
      rulebookName: preset.name,
      briefSummary: preset.briefSummary,
      isAlreadyMember: memberBrandSet.has(row.brand.id),
      applicationStatus: appByCampaign.get(row.campaign.id) ?? null,
      createdAt: row.campaign.createdAt.toISOString(),
    };
  });
}

export async function listUserCampaignApplications(
  userId: string,
): Promise<CampaignApplicationRecord[]> {
  const db = getPostgresDb();
  const rows = await db
    .select({
      app: campaignApplications,
      brand: brands,
      campaign: campaigns,
      profile: userProfiles,
    })
    .from(campaignApplications)
    .innerJoin(brands, eq(campaignApplications.brandId, brands.id))
    .innerJoin(campaigns, eq(campaignApplications.campaignId, campaigns.id))
    .innerJoin(userProfiles, eq(campaignApplications.userId, userProfiles.id))
    .where(eq(campaignApplications.userId, userId))
    .orderBy(desc(campaignApplications.createdAt));

  return rows.map((r) => ({
    id: r.app.id,
    brandId: r.app.brandId,
    brandName: r.brand.name,
    campaignId: r.app.campaignId,
    campaignName: r.campaign.name,
    campaignNiche: r.campaign.niche,
    userId: r.app.userId,
    applicantName: r.profile.fullName,
    applicantEmail: r.profile.email,
    creatorHandle: r.app.creatorHandle,
    socialAccounts: resolveSocialAccountsWithFallback(
      Array.isArray(r.app.socialAccounts) && (r.app.socialAccounts as unknown[]).length > 0
        ? r.app.socialAccounts
        : r.profile.socialAccounts,
      "tiktok_shop",
      r.app.creatorHandle,
    ),
    pitchNote: r.app.pitchNote,
    status: r.app.status as CampaignApplicationStatus,
    reviewedBy: r.app.reviewedBy,
    reviewedAt: r.app.reviewedAt ? r.app.reviewedAt.toISOString() : null,
    createdAt: r.app.createdAt.toISOString(),
  }));
}

export async function applyToPublicCampaign(params: {
  readonly userId: string;
  readonly campaignId: string;
  readonly creatorHandle: string;
  readonly pitchNote: string;
}): Promise<CampaignApplicationRecord> {
  const db = getPostgresDb();
  const rows = await db
    .select({
      campaign: campaigns,
      brand: brands,
    })
    .from(campaigns)
    .innerJoin(brands, eq(campaigns.brandId, brands.id))
    .where(eq(campaigns.id, params.campaignId))
    .limit(1);

  const found = rows[0];
  if (!found) {
    throw new ApiError(404, "CAMPAIGN_NOT_FOUND", "Kampanye tidak ditemukan.");
  }
  if (!found.campaign.isPublic) {
    throw new ApiError(
      403,
      "CAMPAIGN_NOT_PUBLIC",
      "Kampanye ini bersifat privat dan hanya bisa diikuti melalui Kode Undangan Brand.",
    );
  }

  const existingMember = await db
    .select({ id: brandMemberships.id })
    .from(brandMemberships)
    .where(
      and(
        eq(brandMemberships.brandId, found.brand.id),
        eq(brandMemberships.userId, params.userId),
        eq(brandMemberships.status, "active"),
      ),
    )
    .limit(1);

  if (existingMember[0]) {
    throw new ApiError(
      409,
      "ALREADY_BRAND_MEMBER",
      `Anda sudah bergabung di brand ${found.brand.name}. Anda bisa langsung mengunggah video ke kampanye ini.`,
    );
  }

  const existingApp = await db
    .select({ id: campaignApplications.id, status: campaignApplications.status })
    .from(campaignApplications)
    .where(
      and(
        eq(campaignApplications.campaignId, params.campaignId),
        eq(campaignApplications.userId, params.userId),
      ),
    )
    .limit(1);

  if (existingApp[0]) {
    throw new ApiError(
      409,
      "APPLICATION_ALREADY_EXISTS",
      `Anda sudah pernah mengajukan lamaran ke kampanye ini (status: ${existingApp[0].status}).`,
    );
  }

  const normalizedHandle = normalizeHandle(params.creatorHandle);
  if (!normalizedHandle || normalizedHandle.length < 3) {
    throw new ApiError(422, "INVALID_HANDLE", "Isi akun @handle kreator minimal 2 karakter sebelum melamar.");
  }

  const [profile] = await db
    .select()
    .from(userProfiles)
    .where(eq(userProfiles.id, params.userId))
    .limit(1);

  const profileSocials = resolveSocialAccountsWithFallback(
    profile?.socialAccounts,
    "tiktok_shop",
    normalizedHandle,
  );

  const [inserted] = await db
    .insert(campaignApplications)
    .values({
      brandId: found.brand.id,
      campaignId: found.campaign.id,
      userId: params.userId,
      creatorHandle: normalizedHandle,
      socialAccounts: profileSocials,
      pitchNote: params.pitchNote.trim().slice(0, 600),
      status: "PENDING",
    })
    .returning();

  return {
    id: inserted.id,
    brandId: inserted.brandId,
    brandName: found.brand.name,
    campaignId: inserted.campaignId,
    campaignName: found.campaign.name,
    campaignNiche: found.campaign.niche,
    userId: inserted.userId,
    applicantName: profile?.fullName ?? "Kreator",
    applicantEmail: profile?.email ?? "",
    creatorHandle: inserted.creatorHandle,
    socialAccounts: profileSocials,
    pitchNote: inserted.pitchNote,
    status: inserted.status as CampaignApplicationStatus,
    reviewedBy: null,
    reviewedAt: null,
    createdAt: inserted.createdAt.toISOString(),
  };
}

export async function listBrandApplications(
  brandId: string,
): Promise<CampaignApplicationRecord[]> {
  const db = getPostgresDb();
  const rows = await db
    .select({
      app: campaignApplications,
      brand: brands,
      campaign: campaigns,
      profile: userProfiles,
    })
    .from(campaignApplications)
    .innerJoin(brands, eq(campaignApplications.brandId, brands.id))
    .innerJoin(campaigns, eq(campaignApplications.campaignId, campaigns.id))
    .innerJoin(userProfiles, eq(campaignApplications.userId, userProfiles.id))
    .where(eq(campaignApplications.brandId, brandId))
    .orderBy(desc(campaignApplications.createdAt));

  return rows.map((r) => ({
    id: r.app.id,
    brandId: r.app.brandId,
    brandName: r.brand.name,
    campaignId: r.app.campaignId,
    campaignName: r.campaign.name,
    campaignNiche: r.campaign.niche,
    userId: r.app.userId,
    applicantName: r.profile.fullName,
    applicantEmail: r.profile.email,
    creatorHandle: r.app.creatorHandle,
    socialAccounts: resolveSocialAccountsWithFallback(
      Array.isArray(r.app.socialAccounts) && (r.app.socialAccounts as unknown[]).length > 0
        ? r.app.socialAccounts
        : r.profile.socialAccounts,
      "tiktok_shop",
      r.app.creatorHandle,
    ),
    pitchNote: r.app.pitchNote,
    status: r.app.status as CampaignApplicationStatus,
    reviewedBy: r.app.reviewedBy,
    reviewedAt: r.app.reviewedAt ? r.app.reviewedAt.toISOString() : null,
    createdAt: r.app.createdAt.toISOString(),
  }));
}

export async function reviewCampaignApplication(params: {
  readonly brandId: string;
  readonly applicationId: string;
  readonly decision: "APPROVED" | "REJECTED";
  readonly reviewerUserId: string;
  readonly reviewerLabel: string;
}): Promise<CampaignApplicationRecord> {
  const db = getPostgresDb();
  const rows = await db
    .select({
      app: campaignApplications,
      brand: brands,
      campaign: campaigns,
      profile: userProfiles,
    })
    .from(campaignApplications)
    .innerJoin(brands, eq(campaignApplications.brandId, brands.id))
    .innerJoin(campaigns, eq(campaignApplications.campaignId, campaigns.id))
    .innerJoin(userProfiles, eq(campaignApplications.userId, userProfiles.id))
    .where(
      and(
        eq(campaignApplications.id, params.applicationId),
        eq(campaignApplications.brandId, params.brandId),
      ),
    )
    .limit(1);

  const found = rows[0];
  if (!found) {
    throw new ApiError(404, "APPLICATION_NOT_FOUND", "Lamaran kreator tidak ditemukan pada brand ini.");
  }
  if (found.app.status !== "PENDING") {
    throw new ApiError(409, "APPLICATION_ALREADY_REVIEWED", "Lamaran ini sudah ditinjau sebelumnya.");
  }

  const reviewedAt = new Date();
  await db.transaction(async (tx) => {
    await tx
      .update(campaignApplications)
      .set({
        status: params.decision,
        reviewedBy: params.reviewerUserId,
        reviewedAt,
      })
      .where(eq(campaignApplications.id, found.app.id));

    if (params.decision === "APPROVED") {
      const existingMember = await tx
        .select()
        .from(brandMemberships)
        .where(
          and(
            eq(brandMemberships.brandId, params.brandId),
            eq(brandMemberships.userId, found.app.userId),
          ),
        )
        .limit(1);

      if (!existingMember[0]) {
        await tx.insert(brandMemberships).values({
          brandId: params.brandId,
          userId: found.app.userId,
          role: "kreator",
          status: "active",
        });
      }

      const appSocials = resolveSocialAccountsWithFallback(
        Array.isArray(found.app.socialAccounts) && (found.app.socialAccounts as unknown[]).length > 0
          ? found.app.socialAccounts
          : found.profile.socialAccounts,
        "tiktok_shop",
        found.app.creatorHandle,
      );

      await ensureCreatorInBrandTx(tx, {
        brandId: params.brandId,
        userId: found.app.userId,
        handle: found.app.creatorHandle,
        displayName: found.profile.fullName,
        socialAccounts: appSocials,
      });
    }

    await tx.insert(auditLogs).values({
      brandId: params.brandId,
      campaignId: found.campaign.id,
      agentRunId: null,
      actorType: "HUMAN_HITL",
      actorId: params.reviewerLabel,
      eventType:
        params.decision === "APPROVED" ? "application.approved" : "application.rejected",
      summary:
        params.decision === "APPROVED"
          ? `Menyetujui lamaran ${found.app.creatorHandle} untuk bergabung ke kampanye '${found.campaign.name}'.`
          : `Menolak lamaran ${found.app.creatorHandle} untuk kampanye '${found.campaign.name}'.`,
      entityType: "campaign_application",
      entityId: found.app.id,
      reversible: false,
      rolledBack: false,
    });
  });

  return {
    id: found.app.id,
    brandId: found.app.brandId,
    brandName: found.brand.name,
    campaignId: found.app.campaignId,
    campaignName: found.campaign.name,
    campaignNiche: found.campaign.niche,
    userId: found.app.userId,
    applicantName: found.profile.fullName,
    applicantEmail: found.profile.email,
    creatorHandle: found.app.creatorHandle,
    socialAccounts: resolveSocialAccountsWithFallback(
      Array.isArray(found.app.socialAccounts) && (found.app.socialAccounts as unknown[]).length > 0
        ? found.app.socialAccounts
        : found.profile.socialAccounts,
      "tiktok_shop",
      found.app.creatorHandle,
    ),
    pitchNote: found.app.pitchNote,
    status: params.decision,
    reviewedBy: params.reviewerUserId,
    reviewedAt: reviewedAt.toISOString(),
    createdAt: found.app.createdAt.toISOString(),
  };
}

export async function listCampaignsForBrandIds(
  brandIds: readonly string[],
): Promise<Array<{ readonly id: string; readonly brandId: string; readonly brandName: string; readonly name: string; readonly niche: string; readonly rulebookPreset: RulebookPresetId; readonly isPublic: boolean }>> {
  if (brandIds.length === 0) return [];
  const db = getPostgresDb();
  const rows = await db
    .select({
      campaign: campaigns,
      brand: brands,
    })
    .from(campaigns)
    .innerJoin(brands, eq(campaigns.brandId, brands.id))
    .where(inArray(campaigns.brandId, [...brandIds]))
    .orderBy(desc(campaigns.createdAt));

  return rows.map((r) => ({
    id: r.campaign.id,
    brandId: r.brand.id,
    brandName: r.brand.name,
    name: r.campaign.name,
    niche: r.campaign.niche,
    rulebookPreset: r.campaign.rulebookPreset as RulebookPresetId,
    isPublic: r.campaign.isPublic,
  }));
}
