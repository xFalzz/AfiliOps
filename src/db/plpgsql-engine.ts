import { sql } from "drizzle-orm";
import { getOptionalPostgresDb } from "./client";

export interface PlpgsqlCampaignMetrics {
  readonly brandId: string;
  readonly campaignId: string;
  readonly totalSubmissions: number;
  readonly approvedSubmissions: number;
  readonly revisionSubmissions: number;
  readonly avgComplianceScore: number;
  readonly pendingHitlCount: number;
  readonly totalValidOrders: number;
  readonly totalReturnedOrders: number;
  readonly totalCancelledOrders: number;
  readonly totalNetPayoutIdr: string;
  readonly totalPreventedLeakageIdr: string;
  readonly creatorsCount: number;
  readonly computedBy: string;
}

export interface PlpgsqlDeveloperTelemetry {
  readonly scopeBrandId: string | null;
  readonly postgresVersion: string;
  readonly plpgsqlCoreVersion: string;
  readonly tableCounts: Record<string, number>;
  readonly measuredAt: string;
}

export interface PlpgsqlGateRecomputeResult {
  readonly updatedCount: number;
  readonly maxAutoQueuePayoutIdr?: string;
  readonly requireApprovedPhaseA?: boolean;
  readonly computedBy?: string;
  readonly status?: string;
}

export interface PlpgsqlSecuritySelfCheck {
  readonly passed: boolean;
  readonly publicTablesCount: number;
  readonly rlsEnabledTablesCount: number;
  readonly unprotectedTables: readonly string[];
  readonly rlsPoliciesCount: number;
  readonly auditImmutabilityTriggerActive: boolean;
  readonly checkedAt: string;
}

function extractFirstRowValue<T>(rows: unknown, key: string): T | null {
  if (!Array.isArray(rows) || rows.length === 0) return null;
  const first = rows[0] as Record<string, unknown> | undefined;
  if (!first || !(key in first)) return null;
  return (first[key] as T) ?? null;
}

/**
 * Call Supabase PLpgSQL RPC: public.afiliops_get_campaign_dashboard_metrics
 */
export async function fetchPlpgsqlCampaignMetrics(
  brandId: string,
  campaignId: string,
): Promise<PlpgsqlCampaignMetrics | null> {
  const db = getOptionalPostgresDb();
  if (!db) return null;
  try {
    const rows = await db.execute(
      sql`SELECT public.afiliops_get_campaign_dashboard_metrics(${brandId}::uuid, ${campaignId}::uuid) AS payload`,
    );
    return extractFirstRowValue<PlpgsqlCampaignMetrics>(rows, "payload");
  } catch {
    return null;
  }
}

/**
 * Call Supabase PLpgSQL RPC: public.afiliops_get_developer_telemetry
 */
export async function fetchPlpgsqlDeveloperTelemetry(
  brandId: string | null = null,
): Promise<PlpgsqlDeveloperTelemetry | null> {
  const db = getOptionalPostgresDb();
  if (!db) return null;
  try {
    const rows = brandId
      ? await db.execute(
          sql`SELECT public.afiliops_get_developer_telemetry(${brandId}::uuid) AS payload`,
        )
      : await db.execute(sql`SELECT public.afiliops_get_developer_telemetry(NULL::uuid) AS payload`);
    return extractFirstRowValue<PlpgsqlDeveloperTelemetry>(rows, "payload");
  } catch {
    return null;
  }
}

/**
 * Call Supabase PLpgSQL atomic policy gate recomputation:
 * public.afiliops_recompute_campaign_payout_gates
 */
export async function runPlpgsqlRecomputePayoutGates(
  brandId: string,
  campaignId: string,
): Promise<PlpgsqlGateRecomputeResult | null> {
  const db = getOptionalPostgresDb();
  if (!db) return null;
  try {
    const rows = await db.execute(
      sql`SELECT public.afiliops_recompute_campaign_payout_gates(${brandId}::uuid, ${campaignId}::uuid) AS payload`,
    );
    return extractFirstRowValue<PlpgsqlGateRecomputeResult>(rows, "payload");
  } catch {
    return null;
  }
}

/**
 * Call Supabase PLpgSQL live RLS & audit-immutability security self-check:
 * public.afiliops_brand_isolation_self_check
 */
export async function fetchPlpgsqlSecuritySelfCheck(): Promise<PlpgsqlSecuritySelfCheck | null> {
  const db = getOptionalPostgresDb();
  if (!db) return null;
  try {
    const rows = await db.execute(
      sql`SELECT public.afiliops_brand_isolation_self_check() AS payload`,
    );
    return extractFirstRowValue<PlpgsqlSecuritySelfCheck>(rows, "payload");
  } catch {
    return null;
  }
}
