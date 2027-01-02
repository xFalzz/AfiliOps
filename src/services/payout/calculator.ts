import { createHash } from "node:crypto";
import type { AutonomyPolicy, PayoutAnomaly, PayoutOrderStats, PayoutStatus } from "@/db/types";
import { clampNonNegativePayout, mulBpsRoundHalfUp } from "@/lib/money";
import { escapeCsvField } from "@/lib/security";
import type { CleanedAffiliateCsvResult } from "./csv-parser";

export interface CalculatePayoutInput {
  readonly campaignId: string;
  readonly creatorId: string;
  readonly creatorHandle: string;
  readonly period: string;
  readonly baseFeeIdr: bigint;
  readonly bonusIdr: bigint;
  readonly commissionBps: number;
  readonly cleaned: CleanedAffiliateCsvResult;
  readonly anomalies: readonly PayoutAnomaly[];
  readonly policy: AutonomyPolicy;
  readonly phaseACleared: boolean;
}

export interface DeterministicPayoutResult {
  readonly idempotencyKey: string;
  readonly baseFeeIdr: bigint;
  readonly grossSalesIdr: bigint;
  readonly validCommissionIdr: bigint;
  readonly bonusIdr: bigint;
  readonly returnDeductionIdr: bigint;
  readonly carryForwardDebtIdr: bigint;
  readonly netPayoutIdr: bigint;
  readonly preventedLeakageIdr: bigint;
  readonly commissionBpsApplied: number;
  readonly orderStats: PayoutOrderStats;
  readonly status: PayoutStatus;
  readonly requiresHitl: boolean;
}

export function generateIdempotencyKey(
  campaignId: string,
  creatorId: string,
  period: string,
): string {
  return createHash("sha256")
    .update(`${campaignId.trim()}:${creatorId.trim()}:${period.trim()}`)
    .digest("hex");
}

export function calculateDeterministicPayouts(
  input: CalculatePayoutInput,
): DeterministicPayoutResult {
  const handle = input.creatorHandle.trim().toLowerCase();
  const completed = input.cleaned.completedOrders.filter((o) => o.creatorHandle === handle);
  const cancelled = input.cleaned.cancelledOrders.filter((o) => o.creatorHandle === handle);
  const returned = input.cleaned.returnedOrders.filter((o) => o.creatorHandle === handle);

  let grossSalesIdr = 0n;
  let validCommissionIdr = 0n;
  for (const order of completed) {
    grossSalesIdr += order.orderAmountIdr;
    validCommissionIdr += mulBpsRoundHalfUp(order.orderAmountIdr, input.commissionBps);
  }

  let returnDeductionIdr = 0n;
  for (const order of returned) {
    returnDeductionIdr += mulBpsRoundHalfUp(order.orderAmountIdr, input.commissionBps);
  }

  let cancelledLeakageIdr = 0n;
  for (const order of cancelled) {
    cancelledLeakageIdr += mulBpsRoundHalfUp(order.orderAmountIdr, input.commissionBps);
  }

  const preventedLeakageIdr = returnDeductionIdr + cancelledLeakageIdr;
  const rawNet = input.baseFeeIdr + validCommissionIdr + input.bonusIdr - returnDeductionIdr;
  const { netPayoutIdr, carryForwardDebtIdr } = clampNonNegativePayout(rawNet);

  const denom = completed.length + returned.length;
  const returnRatePct = denom > 0 ? Math.round((returned.length / denom) * 100) : 0;

  const exceedsThreshold = netPayoutIdr > BigInt(input.policy.maxAutoQueuePayoutIdr);
  const hasAnomalies = input.anomalies.length > 0;
  const phaseABlocked = input.policy.requireApprovedPhaseAForPayout && !input.phaseACleared;
  const requiresHitl = exceedsThreshold || hasAnomalies || phaseABlocked;

  const status: PayoutStatus = requiresHitl
    ? hasAnomalies
      ? "HELD_ANOMALY"
      : "WAITING_HUMAN_APPROVAL"
    : "AUTO_QUEUE_READY";

  return {
    idempotencyKey: generateIdempotencyKey(input.campaignId, input.creatorId, input.period),
    baseFeeIdr: input.baseFeeIdr,
    grossSalesIdr,
    validCommissionIdr,
    bonusIdr: input.bonusIdr,
    returnDeductionIdr,
    carryForwardDebtIdr,
    netPayoutIdr,
    preventedLeakageIdr,
    commissionBpsApplied: input.commissionBps,
    orderStats: {
      totalRawRows: completed.length + cancelled.length + returned.length,
      validCompletedCount: completed.length,
      cancelledCount: cancelled.length,
      returnedCount: returned.length,
      duplicateCount: input.cleaned.duplicateOrderIds.length,
      returnRatePct,
    },
    status,
    requiresHitl,
  };
}

export function generatePayoutSlipCsv(rows: readonly {
  readonly batchId: string;
  readonly period: string;
  readonly creatorHandle: string;
  readonly baseFeeIdr: bigint;
  readonly validCommissionIdr: bigint;
  readonly bonusIdr: bigint;
  readonly returnDeductionIdr: bigint;
  readonly netPayoutIdr: bigint;
  readonly status: PayoutStatus;
  readonly idempotencyKey: string;
}[]): string {
  const headers = [
    "batch_id",
    "period",
    "creator_handle",
    "base_fee_idr",
    "valid_commission_idr",
    "bonus_idr",
    "return_deduction_idr",
    "net_payout_idr",
    "status",
    "idempotency_key",
  ];
  const lines = rows.map((r) =>
    [
      r.batchId,
      r.period,
      r.creatorHandle,
      r.baseFeeIdr.toString(),
      r.validCommissionIdr.toString(),
      r.bonusIdr.toString(),
      r.returnDeductionIdr.toString(),
      r.netPayoutIdr.toString(),
      r.status,
      r.idempotencyKey,
    ]
      .map(escapeCsvField)
      .join(","),
  );
  return `${headers.join(",")}\n${lines.join("\n")}\n`;
}
