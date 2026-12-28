import { NextResponse } from "next/server";
import { getLatestRunForSubmission, getSubmissionForOwner } from "@/db/repository";
import { ApiError, handleApiError } from "@/lib/errors";
import { requireAuthenticatedRole } from "@/lib/supabase/server";

export async function GET(
  _request: Request,
  context: { params: Promise<{ id: string }> },
) {
  try {
    const { actor, supabase } = await requireAuthenticatedRole([
      "owner",
      "admin",
      "developer",
    ]);
    const { id } = await context.params;
    const submission = await getSubmissionForOwner(actor.id, id);
    if (!submission) {
      throw new ApiError(404, "SUBMISSION_NOT_FOUND", `Submission '${id}' tidak ditemukan.`);
    }

    let videoSignedUrl: string | null = null;
    if (submission.videoMimeType && !submission.storagePath.startsWith("text-only/")) {
      const { data } = await supabase.storage
        .from("creator-videos")
        .createSignedUrl(submission.storagePath, 3600);
      videoSignedUrl = data?.signedUrl ?? null;
    }

    const latestRun = await getLatestRunForSubmission(actor.id, id);

    return NextResponse.json(
      {
        submission: { ...submission, videoSignedUrl },
        latestRun,
      },
      { headers: { "Cache-Control": "no-store" } },
    );
  } catch (error) {
    return handleApiError(error);
  }
}
