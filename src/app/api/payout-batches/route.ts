import { NextResponse } from "next/server";
import { DEFAULT_CAMPAIGN_ID, getStore } from "@/db/store";
import { handleApiError } from "@/lib/errors";
import { serializePayoutBatch } from "@/lib/serialize";

export async function GET(request: Request) {
  try {
    const url = new URL(request.url);
    const campaignId = url.searchParams.get("campaignId") || DEFAULT_CAMPAIGN_ID;
    const store = getStore();
    const batches = Array.from(store.payoutBatches.values()).filter(
      (b) => b.campaignId === campaignId,
    );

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
