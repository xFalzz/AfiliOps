import { NextResponse } from "next/server";
import { z } from "zod";
import { getStore } from "@/db/store";
import { ApiError, handleApiError } from "@/lib/errors";
import { enforceRateLimit } from "@/lib/security";
import {
  checkLocalEngineStatus,
  dispatchDirectiveToLocalEngine,
} from "@/services/be-bridge";
import { buildRevisionGuideAndDirective } from "@/services/compliance/evaluator";

const dispatchSchema = z.object({
  submissionId: z.string().min(1),
});

export async function POST(request: Request) {
  try {
    enforceRateLimit(request, "local-engine-dispatch");
    const parsed = dispatchSchema.parse(await request.json());
    const store = getStore();
    const submission = store.submissions.get(parsed.submissionId);
    if (!submission) {
      throw new ApiError(404, "SUBMISSION_NOT_FOUND", "Pengajuan klip tidak ditemukan.");
    }

    const relatedApproval = Array.from(store.approvals.values()).find(
      (a) => a.submissionId === submission.id,
    );
    const companion = await checkLocalEngineStatus();
    const guide = buildRevisionGuideAndDirective(
      submission,
      relatedApproval?.agentRunId ?? submission.id,
      companion.studioUrl,
      relatedApproval?.status === "APPROVED",
    );
    const directive = relatedApproval?.cutFixDirective ?? guide.cutFixDirective;

    const result = await dispatchDirectiveToLocalEngine({
      submissionId: submission.id,
      creatorHandle: submission.creatorHandle,
      directive,
    });

    store.appendAudit({
      campaignId: submission.campaignId,
      agentRunId: relatedApproval?.agentRunId ?? null,
      actorType: "HUMAN_HITL",
      actorId: "Bridge BE-Local-Engine",
      eventType: "local_engine.directive_dispatched",
      summary: `Mengirim CutFixDirective (${directive.operations.length} operasi) untuk ${submission.creatorHandle} (${result.status}).`,
      entityType: "submission",
      entityId: submission.id,
      reversible: false,
    });

    return NextResponse.json(result, { headers: { "Cache-Control": "no-store" } });
  } catch (error) {
    return handleApiError(error);
  }
}
