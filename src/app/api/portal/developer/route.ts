import { sql } from "drizzle-orm";
import { NextResponse } from "next/server";
import { getOptionalPostgresDb, isDatabaseConfigured } from "@/db/client";
import { fetchPlpgsqlDeveloperTelemetry } from "@/db/plpgsql-engine";
import { getDeveloperDiagnosticsPayload } from "@/db/rbac-repository";
import { getAiEnv, getSupabasePublicEnv } from "@/lib/env";
import { handleApiError } from "@/lib/errors";
import { requireAuthenticatedRole } from "@/lib/supabase/server";
import { checkLocalEngineStatus } from "@/services/be-bridge";
import { checkPythonEngineHealth } from "@/services/python-engine-client";

export async function GET(request: Request) {
  try {
    const { actor } = await requireAuthenticatedRole(["developer"]);
    const url = new URL(request.url);
    const filterBrandId = url.searchParams.get("brandId")?.trim() || null;

    const db = getOptionalPostgresDb();
    let dbLatencyMs = -1;
    let dbReachable = false;

    if (db) {
      const t0 = Date.now();
      try {
        await db.execute(sql`select 1`);
        dbLatencyMs = Date.now() - t0;
        dbReachable = true;
      } catch {
        dbReachable = false;
      }
    }

    const [diagnostics, companion, pythonEngine, plpgsqlTelemetry] = await Promise.all([
      getDeveloperDiagnosticsPayload(filterBrandId),
      checkLocalEngineStatus(),
      checkPythonEngineHealth(),
      dbReachable ? fetchPlpgsqlDeveloperTelemetry(filterBrandId) : Promise.resolve(null),
    ]);

    const aiEnv = getAiEnv();
    const supaEnv = getSupabasePublicEnv();

    return NextResponse.json(
      {
        profile: actor,
        health: {
          databaseConfigured: isDatabaseConfigured(),
          databaseConnected: dbReachable,
          dbLatencyMs,
          supabaseAuthConfigured: supaEnv.isConfigured,
          realtimeEnabled: supaEnv.isConfigured && dbReachable,
          aiProvider: aiEnv.provider,
          model: aiEnv.model,
          liteModel: aiEnv.liteModel,
          companion,
          pythonEngine,
          plpgsqlCore: {
            enabled: Boolean(plpgsqlTelemetry),
            postgresVersion: plpgsqlTelemetry?.postgresVersion ?? null,
            plpgsqlCoreVersion: plpgsqlTelemetry?.plpgsqlCoreVersion ?? null,
          },
          timestamp: new Date().toISOString(),
        },
        ...diagnostics,
      },
      { headers: { "Cache-Control": "no-store" } },
    );
  } catch (error) {
    return handleApiError(error);
  }
}
