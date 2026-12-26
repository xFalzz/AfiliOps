import { NextResponse } from "next/server";
import { getStore } from "@/db/store";
import { ApiError, handleApiError } from "@/lib/errors";
import { checkLocalEngineStatus } from "@/services/be-bridge";
import { buildRevisionGuideAndDirective } from "@/services/compliance/evaluator";

export async function GET(
  _request: Request,
  context: { params: Promise<{ id: string }> },
) {
  try {
    const { id } = await context.params;
    const store = getStore();
    const submission = store.submissions.get(id);
    if (!submission) {
      throw new ApiError(404, "SUBMISSION_NOT_FOUND", `Submission '${id}' tidak ditemukan.`);
    }

    const latestRun = Array.from(store.agentRuns.values())
      .filter((r) => r.submissionId === id)
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt))[0];
    const relatedApproval = Array.from(store.approvals.values()).find(
      (a) => a.submissionId === id,
    );
    const companion = await checkLocalEngineStatus();

    const guide = buildRevisionGuideAndDirective(
      submission,
      latestRun?.id ?? submission.id,
      companion.studioUrl,
      relatedApproval?.status === "APPROVED",
    );

    return NextResponse.json(
      {
        submissionId: submission.id,
        creatorHandle: submission.creatorHandle,
        version: submission.version,
        complianceScore: submission.complianceScore,
        companionMode: companion.mode,
        lunaStudioUrl: companion.studioUrl,
        summary: guide.summary,
        actionItems: guide.actionItems,
        cutFixDirective: relatedApproval?.cutFixDirective ?? guide.cutFixDirective,
      },
      { headers: { "Cache-Control": "no-store" } },
    );
  } catch (error) {
    return handleApiError(error);
  }
}
