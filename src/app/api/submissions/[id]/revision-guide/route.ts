import { NextResponse } from "next/server";
import {
  getLatestRunForSubmission,
  getSubmissionForBrand,
  listApprovalsForCampaign,
} from "@/db/repository";
import { ApiError, handleApiError } from "@/lib/errors";
import { requireBrandAccess } from "@/lib/supabase/server";
import { checkLocalEngineStatus } from "@/services/be-bridge";
import { buildRevisionGuideAndDirective } from "@/services/compliance/evaluator";

export async function GET(
  _request: Request,
  context: { params: Promise<{ id: string }> },
) {
  try {
    const { brand } = await requireBrandAccess(["owner", "admin"]);
    const { id } = await context.params;
    const submission = await getSubmissionForBrand(brand.id, id);
    if (!submission) {
      throw new ApiError(404, "SUBMISSION_NOT_FOUND", `Draf video '${id}' tidak ditemukan pada brand aktif.`);
    }

    const [latestRun, approvalRes, companion] = await Promise.all([
      getLatestRunForSubmission(brand.id, id),
      listApprovalsForCampaign(brand.id, submission.campaignId),
      checkLocalEngineStatus(),
    ]);

    const relatedApproval = approvalRes.approvals.find((a) => a.submissionId === id);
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
