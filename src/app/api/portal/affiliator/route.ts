import { NextResponse } from "next/server";
import { getAffiliatorPortalPayload } from "@/db/rbac-repository";
import { handleApiError } from "@/lib/errors";
import { serializePayoutBatch } from "@/lib/serialize";
import { requireAuthenticatedRole } from "@/lib/supabase/server";

export async function GET() {
  try {
    const { actor } = await requireAuthenticatedRole(["kreator", "developer"]);
    const payload = await getAffiliatorPortalPayload({
      userId: actor.id,
      creatorHandle: actor.creatorHandle,
    });

    const totalNetPayoutIdr = payload.batches.reduce((s, b) => s + b.netPayoutIdr, 0n);
    const settledIdr = payload.batches
      .filter((b) => b.status === "SETTLED")
      .reduce((s, b) => s + b.netPayoutIdr, 0n);
    const pendingIdr = payload.batches
      .filter((b) => b.status !== "SETTLED")
      .reduce((s, b) => s + b.netPayoutIdr, 0n);
    const totalValidOrders = payload.batches.reduce(
      (s, b) => s + b.orderStats.validCompletedCount,
      0,
    );
    const totalReturnedOrders = payload.batches.reduce(
      (s, b) => s + b.orderStats.returnedCount,
      0,
    );

    return NextResponse.json(
      {
        profile: actor,
        creatorProfile: payload.creatorProfile
          ? {
              ...payload.creatorProfile,
              defaultBaseFeeIdr: payload.creatorProfile.defaultBaseFeeIdr.toString(),
            }
          : null,
        campaigns: payload.campaigns,
        batches: payload.batches.map(serializePayoutBatch),
        summary: {
          totalNetPayoutIdr: totalNetPayoutIdr.toString(),
          settledIdr: settledIdr.toString(),
          pendingIdr: pendingIdr.toString(),
          totalValidOrders,
          totalReturnedOrders,
          returnRatePct:
            totalValidOrders + totalReturnedOrders > 0
              ? Math.round((totalReturnedOrders / (totalValidOrders + totalReturnedOrders)) * 100)
              : 0,
        },
      },
      { headers: { "Cache-Control": "no-store" } },
    );
  } catch (error) {
    return handleApiError(error);
  }
}
