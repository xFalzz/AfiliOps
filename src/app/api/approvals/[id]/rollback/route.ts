import { NextResponse } from "next/server";
import { handleApiError } from "@/lib/errors";
import { enforceRateLimit } from "@/lib/security";
import { requireBrandAccess } from "@/lib/supabase/server";
import { rollbackDbAuditAction } from "@/services/agent/db-orchestrator";

export async function POST(
  request: Request,
  context: { params: Promise<{ id: string }> },
) {
  try {
    enforceRateLimit(request, "approval-rollback");
    const { actor, brand } = await requireBrandAccess(["owner"]);
    const { id } = await context.params;

    const result = await rollbackDbAuditAction({
      brandId: brand.id,
      targetId: id,
      actorLabel: `${actor.displayName} (${actor.email})`,
    });

    return NextResponse.json(result, { headers: { "Cache-Control": "no-store" } });
  } catch (error) {
    return handleApiError(error);
  }
}
