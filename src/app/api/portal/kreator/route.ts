import { NextResponse } from "next/server";
import { getKreatorPortalPayload } from "@/db/rbac-repository";
import { handleApiError } from "@/lib/errors";
import { serializePayoutBatch } from "@/lib/serialize";
import { requireAuthenticatedActor } from "@/lib/supabase/server";

export async function GET(request: Request) {
  try {
    const { actor, supabase } = await requireAuthenticatedActor();
    const url = new URL(request.url);
    const filterBrandId = url.searchParams.get("brandId")?.trim() || null;

    const payload = await getKreatorPortalPayload({
      userId: actor.id,
      creatorHandle: actor.creatorHandle,
      filterBrandId,
      isPlatformDeveloper: actor.isPlatformDeveloper,
    });

    const submissionsWithUrls = await Promise.all(
      payload.submissions.map(async (sub) => {
        if (sub.videoMimeType && sub.storagePath && !sub.storagePath.startsWith("text-only/")) {
          const { data } = await supabase.storage
            .from("creator-videos")
            .createSignedUrl(sub.storagePath, 3600);
          return { ...sub, videoSignedUrl: data?.signedUrl ?? null };
        }
        return { ...sub, videoSignedUrl: null };
      }),
    );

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
        memberships: payload.memberships,
        brandRates: payload.brandRates.map((r) => ({
          ...r,
          defaultBaseFeeIdr: r.defaultBaseFeeIdr.toString(),
        })),
        creatorProfile: payload.creatorProfile
          ? {
              ...payload.creatorProfile,
              defaultBaseFeeIdr: payload.creatorProfile.defaultBaseFeeIdr.toString(),
            }
          : null,
        campaigns: payload.campaigns,
        publicCampaigns: payload.publicCampaigns,
        applications: payload.applications,
        submissions: submissionsWithUrls,
        batches: payload.batches.map(serializePayoutBatch),
        payoutSummary: {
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
