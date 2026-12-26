import { NextResponse } from "next/server";
import { handleApiError } from "@/lib/errors";
import { syncFromBeLocalEngine } from "@/services/be-bridge";

export async function GET() {
  try {
    const snapshot = await syncFromBeLocalEngine();
    return NextResponse.json(snapshot, { headers: { "Cache-Control": "no-store" } });
  } catch (error) {
    return handleApiError(error);
  }
}
