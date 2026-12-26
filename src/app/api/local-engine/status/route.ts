import { NextResponse } from "next/server";
import { handleApiError } from "@/lib/errors";
import { checkLocalEngineStatus } from "@/services/be-bridge";

export async function GET() {
  try {
    const status = await checkLocalEngineStatus();
    return NextResponse.json(status, { headers: { "Cache-Control": "no-store" } });
  } catch (error) {
    return handleApiError(error);
  }
}
