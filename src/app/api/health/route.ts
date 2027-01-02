import { sql } from "drizzle-orm";
import { NextResponse } from "next/server";
import { getOptionalPostgresDb, isDatabaseConfigured } from "@/db/client";
import {
  fetchPlpgsqlDeveloperTelemetry,
  fetchPlpgsqlSecuritySelfCheck,
} from "@/db/plpgsql-engine";
import { getAiEnv, getSupabasePublicEnv } from "@/lib/env";
import { checkPythonEngineHealth } from "@/services/python-engine-client";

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

  const [pythonEngine, plpgsqlTelemetry, securitySelfCheck] = await Promise.all([
    checkPythonEngineHealth(),
    dbReachable ? fetchPlpgsqlDeveloperTelemetry(null) : Promise.resolve(null),
    dbReachable ? fetchPlpgsqlSecuritySelfCheck() : Promise.resolve(null),
  ]);

  return NextResponse.json(
    {
      status: dbReachable ? "ok" : "degraded",
      service: "afiliops-ai-finishing-dashboard",
      engine: "Engine 2 (Polyglot: Next.js TypeScript + Python FastAPI + Supabase PLpgSQL)",
      aiProvider: aiEnv.provider,
      model: aiEnv.model,
      liteModel: aiEnv.liteModel,
      databaseMode: isDatabaseConfigured() ? "supabase-postgresql-plpgsql" : "unconfigured",
      databaseConnected: dbReachable,
      supabaseAuthConfigured: supaEnv.isConfigured,
      realtimeEnabled: supaEnv.isConfigured && dbReachable,
      polyglotStack: {
        gateway: "nextjs-typescript",
        pythonEngine,
        plpgsqlCore: {
          enabled: Boolean(plpgsqlTelemetry),
          postgresVersion: plpgsqlTelemetry?.postgresVersion ?? null,
          plpgsqlCoreVersion: plpgsqlTelemetry?.plpgsqlCoreVersion ?? null,
          rlsSelfCheckPassed: securitySelfCheck?.passed ?? null,
          rlsPoliciesCount: securitySelfCheck?.rlsPoliciesCount ?? null,
          auditImmutabilityTriggerActive:
            securitySelfCheck?.auditImmutabilityTriggerActive ?? null,
        },
      },
      timestamp: new Date().toISOString(),
    },
    { headers: { "Cache-Control": "no-store" } },
  );
}
