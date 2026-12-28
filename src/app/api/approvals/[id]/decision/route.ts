import { NextResponse } from "next/server";
import { z } from "zod";
import { getApprovalForOwner } from "@/db/repository";
import { ApiError, handleApiError } from "@/lib/errors";
import { enforceRateLimit } from "@/lib/security";
import { requireAuthenticatedRole } from "@/lib/supabase/server";
import { processDbApprovalDecision } from "@/services/agent/db-orchestrator";

const decisionSchema = z.object({
  decision: z.enum(["APPROVE", "OVERRIDE_ADD_EXCEPTION", "REJECT_WITH_FEEDBACK"]),
  editedDraftMessage: z.string().max(2000).optional(),
  feedback: z.string().max(800).optional(),
  exceptionPattern: z.string().max(160).optional(),
});

export async function POST(
  request: Request,
  context: { params: Promise<{ id: string }> },
) {
  try {
    enforceRateLimit(request, "approval-decision");
    const { actor } = await requireAuthenticatedRole(["owner", "admin", "developer"]);
    const { id } = await context.params;
    const parsed = decisionSchema.parse(await request.json());

    const existingApproval = await getApprovalForOwner(actor.id, id);
    if (
      existingApproval?.type === "PAYOUT" &&
      actor.role !== "owner" &&
      actor.role !== "developer"
    ) {
      throw new ApiError(
        403,
        "OWNER_REQUIRED_FOR_PAYOUT",
        "Persetujuan pencairan atau penahanan komisi khusus untuk Owner Brand.",
      );
    }

    // Identity derived strictly from verified Supabase Auth session (Zero-Trust)
    const result = await processDbApprovalDecision({
      ownerId: actor.id,
      approvalId: id,
      actorLabel: `${actor.displayName} (${actor.email})`,
      decision: parsed.decision,
      editedDraftMessage: parsed.editedDraftMessage,
      feedback: parsed.feedback,
      exceptionPattern: parsed.exceptionPattern,
    });

    return NextResponse.json(result, { headers: { "Cache-Control": "no-store" } });
  } catch (error) {
    return handleApiError(error);
  }
}
