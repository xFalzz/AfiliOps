import { NextResponse } from "next/server";
import { z } from "zod";
import { getStore } from "@/db/store";
import { ApiError, handleApiError } from "@/lib/errors";
import { enforceRateLimit, MAX_CSV_BYTES } from "@/lib/security";
import { serializePayoutBatch } from "@/lib/serialize";
import {
  buildSampleAffiliateCsv,
  runFaseBReconciliation,
} from "@/services/agent/orchestrator";

const jsonReconcileSchema = z.object({
  csvText: z.string().optional(),
  useSample: z.boolean().optional(),
  period: z.string().min(4).max(32).default("2026-12"),
});

export async function POST(
  request: Request,
  context: { params: Promise<{ id: string }> },
) {
  try {
    enforceRateLimit(request, "reconcile");
    const { id } = await context.params;
    const store = getStore();
    const contentType = request.headers.get("content-type") ?? "";

    let csvText = "";
    let period = "2026-12";

    if (contentType.includes("multipart/form-data")) {
      const form = await request.formData();
      const file = form.get("file");
      const rawPeriod = form.get("period");
      if (typeof rawPeriod === "string" && rawPeriod.trim().length >= 4) {
        period = rawPeriod.trim();
      }
      if (file instanceof File) {
        if (file.size > MAX_CSV_BYTES) {
          throw new ApiError(413, "CSV_TOO_LARGE", "Ukuran file CSV melebihi batas 2 MB.");
        }
        csvText = await file.text();
      } else {
        throw new ApiError(422, "CSV_FILE_REQUIRED", "File CSV wajib dilampirkan pada field 'file'.");
      }
    } else {
      const raw = await request.json().catch(() => ({}));
      const parsed = jsonReconcileSchema.parse(raw);
      period = parsed.period;
      csvText =
        parsed.csvText && parsed.csvText.trim().length > 0
          ? parsed.csvText
          : buildSampleAffiliateCsv();
    }

    const result = runFaseBReconciliation({
      store,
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
