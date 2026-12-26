import { NextResponse } from "next/server";
import { isDatabaseConfigured } from "@/db/client";
import { getAiEnv } from "@/lib/env";

export async function GET() {
  const aiEnv = getAiEnv();
  return NextResponse.json(
    {
      status: "ok",
      service: "afiliops-ai-finishing-dashboard",
      engine: "Engine 2 (AI Finishing Trainer + Main Operations Dashboard)",
      aiProvider: aiEnv.provider,
      model: aiEnv.model,
      liteModel: aiEnv.liteModel,
      databaseMode: isDatabaseConfigured() ? "postgresql-drizzle" : "sandbox-in-memory",
      timestamp: new Date().toISOString(),
    },
    { headers: { "Cache-Control": "no-store" } },
  );
}
