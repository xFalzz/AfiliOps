import { createHash } from 'node:crypto';
import type { AutonomyPolicy, PayoutAnomaly, PayoutOrderStats, PayoutStatus } from '@/db/schema';
import { clampNonNegativePayout, mulBpsRoundHalfUp } from '@/lib/money/idr';
import { escapeCsvField } from '@/lib/security/csv-sanitizer';
import type { CleanedAffiliateCsvResult, CleanedAffiliateOrder } from './csv-parser';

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

export interface PayoutSlipCsvInput {
  readonly batchId: string;
  readonly period: string;
  readonly creatorHandle: string;
  readonly baseFeeIdr: bigint;
  readonly validCommissionIdr: bigint;
  readonly bonusIdr: bigint;
  readonly returnDeductionIdr: bigint;
  readonly netPayoutIdr: bigint;
  readonly idempotencyKey: string;
  readonly status: PayoutStatus;
}

export function generateIdempotencyKey(
  campaignId: string,
  creatorId: string,
  period: string,
): string {
  return createHash('sha256')
    .update(`${campaignId.trim()}:${creatorId.trim()}:${period.trim()}`)
    .digest('hex');
}

function byCreator(
  orders: readonly CleanedAffiliateOrder[],
  creatorHandle: string,
): readonly CleanedAffiliateOrder[] {
  const normalized = creatorHandle.trim().toLowerCase();
  return orders.filter((item) => item.creatorHandle === normalized);
}

export function calculateDeterministicPayouts(
  input: CalculatePayoutInput,
): DeterministicPayoutResult {
  const completed = byCreator(input.cleaned.completedOrders, input.creatorHandle);
  const cancelled = byCreator(input.cleaned.cancelledOrders, input.creatorHandle);
  const returned = byCreator(input.cleaned.returnedOrders, input.creatorHandle);

  // Authoritative server-side contract BPS (never trusts untrusted CSV commission_bps overrides)
  const authoritativeBps = input.commissionBps;

  let grossSalesIdr = 0n;
  let validCommissionIdr = 0n;
  for (const order of completed) {
    grossSalesIdr += order.orderAmountIdr;
    validCommissionIdr += mulBpsRoundHalfUp(order.orderAmountIdr, authoritativeBps);
  }

  let returnDeductionIdr = 0n;
  for (const order of returned) {
    returnDeductionIdr += mulBpsRoundHalfUp(order.orderAmountIdr, authoritativeBps);
  }

  let cancelledLeakageIdr = 0n;
  for (const order of cancelled) {
    cancelledLeakageIdr += mulBpsRoundHalfUp(order.orderAmountIdr, authoritativeBps);
  }

  const preventedLeakageIdr = returnDeductionIdr + cancelledLeakageIdr;
  const rawNet =
    input.baseFeeIdr + validCommissionIdr + input.bonusIdr - returnDeductionIdr;
  const { netPayoutIdr, carryForwardDebtIdr } = clampNonNegativePayout(rawNet);

  const denominator = completed.length + returned.length;
  const returnRateBps =
    denominator > 0 ? Math.round((returned.length * 10_000) / denominator) : 0;

  const creatorOrderIds = new Set(
    [...completed, ...cancelled, ...returned].map((o) => o.orderId),
  );
  const creatorDuplicateCount = input.cleaned.duplicateOrderIds.filter((id) =>
    creatorOrderIds.has(id),
  ).length;

  const exceedsThreshold = netPayoutIdr > BigInt(input.policy.maxAutoQueuePayoutIdr);
  const hasAnomalies = input.anomalies.length > 0;
  const phaseABlocked = input.policy.requireApprovedPhaseAForPayout && !input.phaseACleared;
  const requiresHitl = exceedsThreshold || hasAnomalies || phaseABlocked;

  const status: PayoutStatus = requiresHitl
    ? hasAnomalies
      ? 'HELD_ANOMALY'
      : 'WAITING_HUMAN_APPROVAL'
    : 'AUTO_QUEUE_READY';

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
    commissionBpsApplied: authoritativeBps,
    orderStats: {
      totalRawRows: completed.length + cancelled.length + returned.length,
      validCompletedCount: completed.length,
      cancelledCount: cancelled.length,
      returnedCount: returned.length,
      duplicateCount: creatorDuplicateCount,
      rejectedCount: input.cleaned.rejectedRows.length,
      returnRateBps,
    },
    status,
    requiresHitl,
  };
}

export function generatePayoutSlipCsv(slip: PayoutSlipCsvInput): string {
  const headers = [
    'batch_id',
    'period',
    'creator_handle',
    'base_fee_idr',
    'valid_commission_idr',
    'bonus_idr',
    'return_deduction_idr',
    'net_payout_idr',
    'status',
    'idempotency_key',
  ];

  const row = [
    slip.batchId,
    slip.period,
    slip.creatorHandle,
    slip.baseFeeIdr.toString(),
    slip.validCommissionIdr.toString(),
    slip.bonusIdr.toString(),
    slip.returnDeductionIdr.toString(),
    slip.netPayoutIdr.toString(),
    slip.status,
    slip.idempotencyKey,
  ].map(escapeCsvField);

  return `${headers.join(',')}\n${row.join(',')}\n`;
}
