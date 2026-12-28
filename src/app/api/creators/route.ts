import { NextResponse } from "next/server";
import { z } from "zod";
import {
  createCreatorForOwner,
  deleteCreatorForOwner,
  listCreatorsForOwner,
} from "@/db/repository";
import { ApiError, handleApiError } from "@/lib/errors";
import { parseIdrBigInt } from "@/lib/money";
import { enforceRateLimit } from "@/lib/security";
import { serializeCreator } from "@/lib/serialize";
import { requireAuthenticatedRole } from "@/lib/supabase/server";

const createCreatorSchema = z.object({
  handle: z.string().trim().min(2, "Handle kreator minimal 2 karakter.").max(64),
  displayName: z.string().trim().min(2, "Nama kreator minimal 2 karakter.").max(120),
  tier: z.string().trim().min(2).max(64).default("Micro Tier B"),
  platform: z.enum(["tiktok_shop", "shopee_video", "instagram_reels", "youtube_shorts"]).default("tiktok_shop"),
  defaultBaseFeeIdr: z.union([z.number().int().min(0), z.string()]).default(0),
  defaultCommissionBps: z.number().int().min(0).max(5000).default(1000),
});

export async function GET() {
  try {
    const { actor } = await requireAuthenticatedRole(["owner", "admin", "developer"]);
    const list = await listCreatorsForOwner(actor.id);
    return NextResponse.json(
      { creators: list.map(serializeCreator) },
      { headers: { "Cache-Control": "no-store" } },
    );
  } catch (error) {
    return handleApiError(error);
  }
}

export async function POST(request: Request) {
  try {
    enforceRateLimit(request, "creators-write");
    const { actor } = await requireAuthenticatedRole(["owner", "admin", "developer"]);
    const parsed = createCreatorSchema.parse(await request.json());
    const baseFee = parseIdrBigInt(parsed.defaultBaseFeeIdr);
    if (baseFee < 0n) {
      throw new ApiError(422, "INVALID_BASE_FEE", "Base fee IDR tidak boleh negatif.");
    }

    const creator = await createCreatorForOwner({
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

export async function DELETE(request: Request) {
  try {
    enforceRateLimit(request, "creators-write");
    const { actor } = await requireAuthenticatedRole(["owner", "admin", "developer"]);
    const url = new URL(request.url);
    const id = url.searchParams.get("id")?.trim();
    if (!id) {
      throw new ApiError(422, "CREATOR_ID_REQUIRED", "Parameter query 'id' wajib diisi.");
    }
    const deleted = await deleteCreatorForOwner(actor.id, id);
    if (!deleted) {
      throw new ApiError(404, "CREATOR_NOT_FOUND", "Kreator tidak ditemukan.");
    }
    return NextResponse.json({ deleted: true, id });
  } catch (error) {
    return handleApiError(error);
  }
}
