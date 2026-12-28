import { NextResponse } from "next/server";
import { z } from "zod";
import {
  createExceptionForCampaign,
  listActiveExceptionsForCampaign,
  listCampaignsForOwner,
  revokeExceptionForOwner,
} from "@/db/repository";
import { ApiError, handleApiError } from "@/lib/errors";
import { enforceRateLimit } from "@/lib/security";
import { requireAuthenticatedRole } from "@/lib/supabase/server";

const createExceptionSchema = z.object({
  campaignId: z.string().uuid("campaignId wajib berupa UUID kampanye."),
  ruleCode: z.string().trim().min(2).max(64).default("ANY"),
  exceptionPattern: z
    .string()
    .trim()
    .min(6, "Pola pengecualian minimal 6 karakter agar aman dari bypass.")
    .max(160),
  rationale: z.string().trim().min(6, "Alasan pengecualian minimal 6 karakter.").max(400),
});

export async function GET(request: Request) {
  try {
    const { actor } = await requireAuthenticatedRole(["owner", "admin", "developer"]);
    const url = new URL(request.url);
    let campaignId = url.searchParams.get("campaignId")?.trim() || null;

    if (!campaignId) {
      const campaigns = await listCampaignsForOwner(actor.id);
      campaignId = campaigns[0]?.id ?? null;
    }
    if (!campaignId) {
      return NextResponse.json({ exceptions: [] }, { headers: { "Cache-Control": "no-store" } });
    }

    const exceptions = await listActiveExceptionsForCampaign(actor.id, campaignId);
    return NextResponse.json({ exceptions }, { headers: { "Cache-Control": "no-store" } });
  } catch (error) {
    return handleApiError(error);
  }
}

export async function POST(request: Request) {
  try {
    enforceRateLimit(request, "exceptions-write");
    const { actor } = await requireAuthenticatedRole(["owner", "developer"]);
    const parsed = createExceptionSchema.parse(await request.json());

    const exception = await createExceptionForCampaign({
      ownerId: actor.id,
      campaignId: parsed.campaignId,
      ruleCode: parsed.ruleCode,
      exceptionPattern: parsed.exceptionPattern,
      rationale: parsed.rationale,
      approvedBy: `${actor.displayName} (${actor.email})`,
    });

    return NextResponse.json({ exception }, { status: 201 });
  } catch (error) {
    return handleApiError(error);
  }
}

export async function DELETE(request: Request) {
  try {
    enforceRateLimit(request, "exceptions-write");
    const { actor } = await requireAuthenticatedRole(["owner", "developer"]);
    const url = new URL(request.url);
    const id = url.searchParams.get("id")?.trim();
    if (!id) {
      throw new ApiError(422, "EXCEPTION_ID_REQUIRED", "Parameter query 'id' wajib diisi.");
    }

    const res = await revokeExceptionForOwner({
      ownerId: actor.id,
      exceptionId: id,
      actorLabel: `${actor.displayName} (${actor.email})`,
    });

    return NextResponse.json(res);
  } catch (error) {
    return handleApiError(error);
  }
}
