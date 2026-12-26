import { getStore } from "@/db/store";
import { ApiError, handleApiError } from "@/lib/errors";
import { generatePayoutSlipCsv } from "@/services/payout/calculator";

export async function GET(
  _request: Request,
  context: { params: Promise<{ id: string }> },
) {
  try {
    const { id } = await context.params;
    const store = getStore();

    const batches =
      id === "all"
        ? Array.from(store.payoutBatches.values())
        : store.payoutBatches.has(id)
          ? [store.payoutBatches.get(id)!]
          : [];

    if (batches.length === 0) {
      throw new ApiError(404, "PAYOUT_BATCH_NOT_FOUND", `Batch komisi '${id}' tidak ditemukan.`);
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
        ? "afiliops-slip-komisi-all.csv"
        : `afiliops-slip-${batches[0]!.creatorHandle.replace("@", "")}.csv`;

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
