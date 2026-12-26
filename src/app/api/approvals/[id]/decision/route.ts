import { NextResponse } from "next/server";
import { z } from "zod";
import { getStore } from "@/db/store";
import { handleApiError } from "@/lib/errors";
import { enforceRateLimit } from "@/lib/security";
import { processApprovalDecision } from "@/services/agent/orchestrator";

const decisionSchema = z.object({
  decision: z.enum(["APPROVE", "OVERRIDE_ADD_EXCEPTION", "REJECT_WITH_FEEDBACK"]),
  editedDraftMessage: z.string().max(2000).optional(),
  feedback: z.string().max(800).optional(),
  exceptionPattern: z.string().max(160).optional(),
  decidedBy: z.string().max(80).optional(),
});

export async function POST(
  request: Request,
  context: { params: Promise<{ id: string }> },
) {
  try {
    enforceRateLimit(request, "approval-decision");
    const { id } = await context.params;
    const parsed = decisionSchema.parse(await request.json());
    const store = getStore();

    const result = await processApprovalDecision({
      store,
      approvalId: id,
      decision: parsed.decision,
      editedDraftMessage: parsed.editedDraftMessage,
      feedback: parsed.feedback,
      exceptionPattern: parsed.exceptionPattern,
      decidedBy: parsed.decidedBy,
    });

    return NextResponse.json(result, { headers: { "Cache-Control": "no-store" } });
  } catch (error) {
    return handleApiError(error);
  }
}
