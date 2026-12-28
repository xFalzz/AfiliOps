import { getKreatorPortalPayload } from "@/db/rbac-repository";
import {
  getPayoutBatchForOwner,
  listCampaignsForOwner,
  listPayoutBatchesForCampaign,
} from "@/db/repository";
import { ApiError, handleApiError } from "@/lib/errors";
import { requireAuthenticatedRole } from "@/lib/supabase/server";
import { generatePayoutSlipCsv } from "@/services/payout/calculator";

export async function GET(
  request: Request,
  context: { params: Promise<{ id: string }> },
) {
  try {
    const { actor } = await requireAuthenticatedRole([
      "owner",
      "admin",
      "kreator",
      "developer",
    ]);
    const { id } = await context.params;
    const url = new URL(request.url);
    const campaignIdParam = url.searchParams.get("campaignId")?.trim() || null;

    let batches;
    if (actor.role === "kreator") {
      const portal = await getKreatorPortalPayload({
        userId: actor.id,
        creatorHandle: actor.creatorHandle,
      });
      batches = id === "all" ? portal.batches : portal.batches.filter((b) => b.id === id);
    } else if (id === "all") {
      let campaignId = campaignIdParam;
      if (!campaignId) {
        const camps = await listCampaignsForOwner(actor.id);
        campaignId = camps[0]?.id ?? null;
      }
      batches = campaignId ? await listPayoutBatchesForCampaign(actor.id, campaignId) : [];
    } else {
      const single = await getPayoutBatchForOwner(actor.id, id);
      batches = single ? [single] : [];
    }

    if (batches.length === 0) {
      throw new ApiError(404, "PAYOUT_BATCH_NOT_FOUND", `Slip komisi tidak ditemukan.`);
    }

    const csv = generatePayoutSlipCsv(
      batches.map((b) => ({
        batchId: b.id,
        period: b.period,
        creatorHandle: b.creatorHandle,
        baseFeeIdr: b.baseFeeIdr,
        validCommissionIdr: b.validCommissionIdr,
        bonusIdr: b.bonusIdr,
        returnDeductionIdr: b.returnDeductionIdr,
        netPayoutIdr: b.netPayoutIdr,
        status: b.status,
        idempotencyKey: b.idempotencyKey,
      })),
    );

    const filename =
      id === "all"
        ? "rekap-komisi-semua.csv"
        : `slip-komisi-${batches[0]!.creatorHandle.replace("@", "")}.csv`;

    return new Response(csv, {
      status: 200,
      headers: {
        "Content-Type": "text/csv; charset=utf-8",
        "Content-Disposition": `attachment; filename="${filename}"`,
        "Cache-Control": "no-store",
      },
    });
  } catch (error) {
    return handleApiError(error);
  }
}
