import { NextResponse } from "next/server";
import { getStore } from "@/db/store";
import { ApiError, handleApiError } from "@/lib/errors";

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
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt))[0] ?? null;

    return NextResponse.json(
      { submission, latestRun },
      { headers: { "Cache-Control": "no-store" } },
    );
  } catch (error) {
    return handleApiError(error);
  }
}
