import { NextResponse } from "next/server";
import { getLatestRunForSubmission, getSubmissionForBrand } from "@/db/repository";
import { ApiError, handleApiError } from "@/lib/errors";
import { requireBrandAccess } from "@/lib/supabase/server";

export async function GET(
  _request: Request,
  context: { params: Promise<{ id: string }> },
) {
  try {
    const { brand, supabase } = await requireBrandAccess(["owner", "admin"]);
    const { id } = await context.params;
    const submission = await getSubmissionForBrand(brand.id, id);
    if (!submission) {
      throw new ApiError(404, "SUBMISSION_NOT_FOUND", `Draf video '${id}' tidak ditemukan pada brand aktif.`);
    }

    let videoSignedUrl: string | null = null;
    if (submission.videoMimeType && !submission.storagePath.startsWith("text-only/")) {
      const { data } = await supabase.storage
        .from("creator-videos")
        .createSignedUrl(submission.storagePath, 3600);
      videoSignedUrl = data?.signedUrl ?? null;
    }

    const latestRun = await getLatestRunForSubmission(brand.id, id);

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
