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
import { requireBrandAccess } from "@/lib/supabase/server";

const platformSchema = z.enum([
  "tiktok_shop",
  "shopee_video",
  "instagram_reels",
  "youtube_shorts",
]);

const createCreatorSchema = z.object({
  handle: z.string().trim().min(2, "Handle kreator minimal 2 karakter.").max(64),
  displayName: z.string().trim().min(2, "Nama kreator minimal 2 karakter.").max(120),
  tier: z.string().trim().min(2).max(64).default("Kreator Mikro"),
  platform: platformSchema.default("tiktok_shop"),
  defaultBaseFeeIdr: z.union([z.number().int().min(0), z.string()]).default(0),
  defaultCommissionBps: z.number().int().min(0).max(5000).default(1000),
});

const updateCreatorSchema = z.object({
  id: z.string().trim().min(1, "ID kreator wajib diisi."),
  displayName: z.string().trim().min(2, "Nama kreator minimal 2 karakter.").max(120).optional(),
  tier: z.string().trim().min(2).max(64).optional(),
  platform: platformSchema.optional(),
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

    const creator = await createCreatorForBrand({
      brandId: brand.id,
      ownerId: actor.id,
      handle: parsed.handle,
      displayName: parsed.displayName,
      tier: parsed.tier,
      platform: parsed.platform,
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

    const updated = await updateCreatorForBrand({
      brandId: brand.id,
      creatorId: parsed.id,
      displayName: parsed.displayName,
      tier: parsed.tier,
      platform: parsed.platform,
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
