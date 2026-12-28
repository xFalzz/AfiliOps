import { NextResponse } from "next/server";
import { listCampaignsForOwner, listPayoutBatchesForCampaign } from "@/db/repository";
import { handleApiError } from "@/lib/errors";
import { serializePayoutBatch } from "@/lib/serialize";
import { requireAuthenticatedRole } from "@/lib/supabase/server";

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
      return NextResponse.json(
        {
          batches: [],
          summary: {
            totalOrders: 0,
            totalValidOrders: 0,
            totalDroppedOrders: 0,
            directReturnDeductionsIdr: "0",
            heldEscrowIdr: "0",
            totalPreventedLeakageIdr: "0",
            totalNetPayoutIdr: "0",
          },
        },
        { headers: { "Cache-Control": "no-store" } },
      );
    }

    const batches = await listPayoutBatchesForCampaign(actor.id, campaignId);

    const totalValidOrders = batches.reduce((s, b) => s + b.orderStats.validCompletedCount, 0);
    const totalDroppedOrders = batches.reduce(
      (s, b) => s + b.orderStats.returnedCount + b.orderStats.cancelledCount,
      0,
    );
    const directReturnDeductionsIdr = batches.reduce((s, b) => s + b.preventedLeakageIdr, 0n);
    const heldEscrowIdr = batches.reduce(
      (s, b) => s + (b.status === "HELD_ANOMALY" ? b.netPayoutIdr : 0n),
      0n,
    );
    const totalPreventedLeakageIdr = directReturnDeductionsIdr + heldEscrowIdr;
    const totalNetPayoutIdr = batches.reduce((s, b) => s + b.netPayoutIdr, 0n);

    return NextResponse.json(
      {
        batches: batches.map(serializePayoutBatch),
        summary: {
          totalOrders: totalValidOrders + totalDroppedOrders,
          totalValidOrders,
          totalDroppedOrders,
          directReturnDeductionsIdr: directReturnDeductionsIdr.toString(),
          heldEscrowIdr: heldEscrowIdr.toString(),
          totalPreventedLeakageIdr: totalPreventedLeakageIdr.toString(),
          totalNetPayoutIdr: totalNetPayoutIdr.toString(),
        },
      },
      { headers: { "Cache-Control": "no-store" } },
    );
  } catch (error) {
    return handleApiError(error);
  }
}
