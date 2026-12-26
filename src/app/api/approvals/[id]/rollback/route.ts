import { NextResponse } from "next/server";
import { getStore } from "@/db/store";
import { ApiError, handleApiError } from "@/lib/errors";
import { enforceRateLimit } from "@/lib/security";
import { rollbackAuditAction } from "@/services/agent/orchestrator";

export async function POST(
  request: Request,
  context: { params: Promise<{ id: string }> },
) {
  try {
    enforceRateLimit(request, "approval-rollback");
    const { id } = await context.params;
    const store = getStore();

    // Allow passing either an auditLogId directly OR an approvalId
    const matchedLog =
      store.auditLogs.find((l) => l.id === id) ??
      store.auditLogs.find((l) => l.entityId === id && l.reversible && !l.rolledBack);

    if (!matchedLog) {
      throw new ApiError(
        404,
        "ROLLBACK_TARGET_NOT_FOUND",
        "Tidak ditemukan aksi yang dapat di-rollback untuk ID tersebut.",
      );
    }

    const result = rollbackAuditAction(store, matchedLog.id);
    return NextResponse.json(result, { headers: { "Cache-Control": "no-store" } });
  } catch (error) {
    return handleApiError(error);
  }
}
