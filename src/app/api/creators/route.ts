import { NextResponse } from "next/server";
import { z } from "zod";
import {
  createCreatorForBrand,
  deleteCreatorForBrand,
  listCreatorsForBrand,
  updateCreatorForBrand,
} from "@/db/repository";
import { ApiError, handleApiError } from "@/lib/errors";
import { parseIdrBigInt } from "@/lib/money";
import { enforceRateLimit } from "@/lib/security";
import { serializeCreator } from "@/lib/serialize";
import {
  resolveSocialAccountsWithFallback,
  sanitizeSocialAccounts,
  SOCIAL_PLATFORM_IDS,
} from "@/lib/social-platforms";
import { requireBrandAccess } from "@/lib/supabase/server";

const platformSchema = z.enum(SOCIAL_PLATFORM_IDS);

const socialAccountInputSchema = z.object({
  platform: platformSchema,
  username: z.string().trim().min(1).max(160),
});

const createCreatorSchema = z.object({
  handle: z.string().trim().max(80).optional(),
  displayName: z.string().trim().min(2, "Nama kreator minimal 2 karakter.").max(120),
  tier: z.string().trim().min(2).max(64).default("Kreator Mikro"),
  platform: platformSchema.default("tiktok_shop"),
  socialAccounts: z.array(socialAccountInputSchema).max(6).optional(),
  defaultBaseFeeIdr: z.union([z.number().int().min(0), z.string()]).default(0),
  defaultCommissionBps: z.number().int().min(0).max(5000).default(1000),
});

const updateCreatorSchema = z.object({
  id: z.string().trim().min(1, "ID kreator wajib diisi."),
  displayName: z.string().trim().min(2, "Nama kreator minimal 2 karakter.").max(120).optional(),
  tier: z.string().trim().min(2).max(64).optional(),
  platform: platformSchema.optional(),
  socialAccounts: z.array(socialAccountInputSchema).max(6).optional(),
  defaultBaseFeeIdr: z.union([z.number().int().min(0), z.string()]).optional(),
  defaultCommissionBps: z.number().int().min(0).max(5000).optional(),
});

export async function GET() {
  try {
    const { brand } = await requireBrandAccess(["owner", "admin"]);
    const list = await listCreatorsForBrand(brand.id);
    return NextResponse.json(
      { brand, creators: list.map(serializeCreator) },
      { headers: { "Cache-Control": "no-store" } },
    );
  } catch (error) {
    return handleApiError(error);
  }
}

export async function POST(request: Request) {
  try {
    enforceRateLimit(request, "creators-write");
    const { actor, brand } = await requireBrandAccess(["owner", "admin"]);
    const parsed = createCreatorSchema.parse(await request.json());
    const baseFee = parseIdrBigInt(parsed.defaultBaseFeeIdr);
    if (baseFee < 0n) {
      throw new ApiError(422, "INVALID_BASE_FEE", "Fee dasar tidak boleh negatif.");
    }

    const socialAccounts = resolveSocialAccountsWithFallback(
      sanitizeSocialAccounts(parsed.socialAccounts),
      parsed.platform,
      parsed.handle,
    );

    const primaryHandle = socialAccounts[0]?.handle ?? parsed.handle?.trim() ?? "";
    if (primaryHandle.replace(/^@+/, "").length < 2) {
      throw new ApiError(
        422,
        "CREATOR_HANDLE_REQUIRED",
        "Pilih minimal satu sosial media dan isi username kreator minimal 2 karakter.",
      );
    }

    const creator = await createCreatorForBrand({
      brandId: brand.id,
      ownerId: actor.id,
      handle: primaryHandle,
      displayName: parsed.displayName,
      tier: parsed.tier,
      platform: socialAccounts[0]?.platform ?? parsed.platform,
      socialAccounts,
      defaultBaseFeeIdr: baseFee,
      defaultCommissionBps: parsed.defaultCommissionBps,
    });

    return NextResponse.json({ creator: serializeCreator(creator) }, { status: 201 });
  } catch (error) {
    return handleApiError(error);
  }
}

export async function PATCH(request: Request) {
  try {
    enforceRateLimit(request, "creators-write");
    const { brand } = await requireBrandAccess(["owner", "admin"]);
    const parsed = updateCreatorSchema.parse(await request.json());

    let baseFee: bigint | undefined;
    if (parsed.defaultBaseFeeIdr !== undefined) {
      baseFee = parseIdrBigInt(parsed.defaultBaseFeeIdr);
      if (baseFee < 0n) {
        throw new ApiError(422, "INVALID_BASE_FEE", "Fee dasar tidak boleh negatif.");
      }
    }

    const cleanSocials =
      parsed.socialAccounts !== undefined
        ? sanitizeSocialAccounts(parsed.socialAccounts)
        : undefined;

    const updated = await updateCreatorForBrand({
      brandId: brand.id,
      creatorId: parsed.id,
      displayName: parsed.displayName,
      tier: parsed.tier,
      platform: cleanSocials?.[0]?.platform ?? parsed.platform,
      socialAccounts: cleanSocials,
      defaultBaseFeeIdr: baseFee,
      defaultCommissionBps: parsed.defaultCommissionBps,
    });

    if (!updated) {
      throw new ApiError(404, "CREATOR_NOT_FOUND", "Kreator tidak ditemukan pada brand aktif.");
    }

    return NextResponse.json({ creator: serializeCreator(updated) });
  } catch (error) {
    return handleApiError(error);
  }
}

export async function DELETE(request: Request) {
  try {
    enforceRateLimit(request, "creators-write");
    const { brand } = await requireBrandAccess(["owner", "admin"]);
    const url = new URL(request.url);
    const id = url.searchParams.get("id")?.trim();
    if (!id) {
      throw new ApiError(422, "CREATOR_ID_REQUIRED", "Parameter query 'id' wajib diisi.");
    }
    const deleted = await deleteCreatorForBrand(brand.id, id);
    if (!deleted) {
      throw new ApiError(404, "CREATOR_NOT_FOUND", "Kreator tidak ditemukan pada brand aktif.");
    }
    return NextResponse.json({ deleted: true, id });
  } catch (error) {
    return handleApiError(error);
  }
}
