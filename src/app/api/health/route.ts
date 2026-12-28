import { sql } from "drizzle-orm";
import { NextResponse } from "next/server";
import { getOptionalPostgresDb, isDatabaseConfigured } from "@/db/client";
import { getAiEnv, getSupabasePublicEnv } from "@/lib/env";

export async function GET() {
  const aiEnv = getAiEnv();
  const supaEnv = getSupabasePublicEnv();
  let dbReachable = false;

  const db = getOptionalPostgresDb();
  if (db) {
    try {
      await db.execute(sql`select 1`);
      dbReachable = true;
    } catch {
      dbReachable = false;
    }
  }

  return NextResponse.json(
    {
      status: dbReachable ? "ok" : "degraded",
      service: "afiliops-ai-finishing-dashboard",
      engine: "Engine 2 (AI Finishing Trainer + Main Operations Dashboard)",
      aiProvider: aiEnv.provider,
      model: aiEnv.model,
      liteModel: aiEnv.liteModel,
      databaseMode: isDatabaseConfigured() ? "supabase-postgresql-drizzle" : "unconfigured",
      databaseConnected: dbReachable,
      supabaseAuthConfigured: supaEnv.isConfigured,
      realtimeEnabled: supaEnv.isConfigured && dbReachable,
      timestamp: new Date().toISOString(),
    },
    { headers: { "Cache-Control": "no-store" } },
  );
}
