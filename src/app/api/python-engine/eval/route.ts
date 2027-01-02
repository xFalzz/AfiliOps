import { NextResponse } from "next/server";
import { handleApiError } from "@/lib/errors";
import { requireAuthenticatedRole } from "@/lib/supabase/server";
import { checkPythonEngineHealth, runPythonEvalSuite } from "@/services/python-engine-client";

export async function GET() {
  try {
    await requireAuthenticatedRole(["developer"]);
    const status = await checkPythonEngineHealth();
    return NextResponse.json(status, { headers: { "Cache-Control": "no-store" } });
  } catch (error) {
    return handleApiError(error);
  }
}

export async function POST() {
  try {
    await requireAuthenticatedRole(["developer"]);
    const result = await runPythonEvalSuite();
    if (!result) {
      return NextResponse.json(
        {
          available: false,
          message:
            "Python FastAPI Engine (port 8001) belum menyala. Jalankan 'npm run dev:all' atau 'npm run dev:py' terlebih dahulu.",
        },
        { status: 503, headers: { "Cache-Control": "no-store" } },
      );
    }
    return NextResponse.json(
      {
        available: true,
        engine: "python-fastapi-eval-harness",
        ...result,
      },
      { headers: { "Cache-Control": "no-store" } },
    );
  } catch (error) {
    return handleApiError(error);
  }
}
