import { NextResponse } from "next/server";
import { z } from "zod";
import { ApiError, handleApiError } from "@/lib/errors";
import { enforceRateLimit, MAX_CSV_BYTES } from "@/lib/security";
import { serializePayoutBatch } from "@/lib/serialize";
import { requireBrandAccess } from "@/lib/supabase/server";
import { runDbFaseBReconciliation } from "@/services/agent/db-orchestrator";

const jsonReconcileSchema = z.object({
  csvText: z.string().trim().min(10, "Isi CSV transaksi wajib diisi (minimal header + 1 baris)."),
  period: z.string().trim().min(4).max(32).default(() => new Date().toISOString().slice(0, 7)),
});

export async function POST(
  request: Request,
  context: { params: Promise<{ id: string }> },
) {
  try {
    enforceRateLimit(request, "reconcile");
    const { actor, brand } = await requireBrandAccess(["owner", "admin"]);
    const { id } = await context.params;
    const contentType = request.headers.get("content-type") ?? "";

    let csvText = "";
    let period = new Date().toISOString().slice(0, 7);

    if (contentType.includes("multipart/form-data")) {
      const form = await request.formData();
      const file = form.get("file");
      const rawPeriod = form.get("period");
      if (typeof rawPeriod === "string" && rawPeriod.trim().length >= 4) {
        period = rawPeriod.trim();
      }
      if (file instanceof File) {
        if (file.size === 0) {
          throw new ApiError(422, "CSV_EMPTY", "File CSV kosong.");
        }
        if (file.size > MAX_CSV_BYTES) {
          throw new ApiError(413, "CSV_TOO_LARGE", "Ukuran file CSV melebihi batas 2 MB.");
        }
        csvText = await file.text();
      } else {
        throw new ApiError(
          422,
          "CSV_FILE_REQUIRED",
          "File CSV Seller Center wajib dilampirkan pada field 'file'.",
        );
      }
    } else {
      const parsed = jsonReconcileSchema.parse(await request.json());
      period = parsed.period;
      csvText = parsed.csvText;
    }

    const result = await runDbFaseBReconciliation({
      brandId: brand.id,
      actorUserId: actor.id,
      campaignId: id,
      csvText,
      period,
    });

    return NextResponse.json(
      {
        run: result.run,
        batches: result.batches.map(serializePayoutBatch),
        summary: {
          totalValidOrders: result.totalValidOrders,
          totalDroppedOrders: result.totalDroppedOrders,
          duplicateCount: result.duplicateCount,
          totalPreventedLeakageIdr: result.totalPreventedLeakageIdr.toString(),
        },
      },
      { headers: { "Cache-Control": "no-store" } },
    );
  } catch (error) {
    return handleApiError(error);
  }
}
