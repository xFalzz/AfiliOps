/**
 * Kalkulator simulasi Fase B. Rumusnya mengikuti calculateDeterministicPayouts pada branch
 * AI-Training-Finishing dan BE-Local-Engine:
 *   bersih = base fee + komisi order selesai - komisi order retur (minimal 0)
 * Order batal tidak memotong pencairan dan tidak masuk rasio retur.
 */
export const DEFAULT_MAX_RETURN_RATE_PCT = 25;

/** Backend meng-hash `campaignId:creatorId:period` dengan SHA-256. */
export const DEMO_PAYOUT_IDENTITY = "serum-q1:kreator-demo:2027-01";

export type PayoutGateStatus = "AUTO_QUEUE_READY" | "WAITING_HUMAN_APPROVAL" | "HELD_ANOMALY";

export interface EscrowInput {
  readonly completedOrders: number;
  readonly cancelledOrders: number;
  readonly returnedOrders: number;
  readonly avgOrderValueIdr: number;
  /** Rata-rata nilai order yang batal atau diretur. */
  readonly avgDroppedOrderValueIdr: number;
  readonly commissionBps: number;
  readonly baseFeeIdr: number;
  readonly hitlThresholdIdr: number;
  readonly maxReturnRatePct?: number;
}

export interface EscrowResult {
  readonly totalOrders: number;
  readonly netValidGmvIdr: bigint;
  readonly baseFeeIdr: bigint;
  readonly validCommissionIdr: bigint;
  readonly returnDeductionIdr: bigint;
  readonly preventedLeakageIdr: bigint;
  readonly netPayoutIdr: bigint;
  readonly carryForwardDebtIdr: bigint;
  readonly returnRatePct: number;
  readonly gateStatus: PayoutGateStatus;
  readonly gateReasons: readonly string[];
}

export function mulBpsRoundHalfUp(amountIdr: bigint, bps: number): bigint {
  const safeBps = BigInt(Math.max(0, Math.round(bps)));
  return (amountIdr * safeBps + 5_000n) / 10_000n;
}

export function formatIdr(amount: bigint): string {
  const isNegative = amount < 0n;
  const digits = (isNegative ? -amount : amount).toString();
  const formatted = digits.replace(/\B(?=(\d{3})+(?!\d))/g, ".");
  return `${isNegative ? "-Rp " : "Rp "}${formatted}`;
}

function toCount(value: number): bigint {
  return BigInt(Math.max(0, Math.trunc(value)));
}

export function calculateDeterministicEscrow(input: EscrowInput): EscrowResult {
  const completed = toCount(input.completedOrders);
  const cancelled = toCount(input.cancelledOrders);
  const returned = toCount(input.returnedOrders);
  const avgValue = toCount(input.avgOrderValueIdr);
  const avgDroppedValue = toCount(input.avgDroppedOrderValueIdr);
  const threshold = toCount(input.hitlThresholdIdr);
  const maxReturnRatePct = input.maxReturnRatePct ?? DEFAULT_MAX_RETURN_RATE_PCT;

  const totalOrders = Number(completed + cancelled + returned);
  const baseFeeIdr = totalOrders === 0 ? 0n : toCount(input.baseFeeIdr);

  // Pembulatan dilakukan per order, sama seperti backend.
  const droppedCommission = mulBpsRoundHalfUp(avgDroppedValue, input.commissionBps);
  const validCommissionIdr = completed * mulBpsRoundHalfUp(avgValue, input.commissionBps);
  const returnDeductionIdr = returned * droppedCommission;
  const preventedLeakageIdr = (cancelled + returned) * droppedCommission;

  const rawNet = baseFeeIdr + validCommissionIdr - returnDeductionIdr;
  const netPayoutIdr = rawNet > 0n ? rawNet : 0n;
  const carryForwardDebtIdr = rawNet < 0n ? -rawNet : 0n;

  const rateBase = Number(completed + returned);
  const returnRatePct = rateBase > 0 ? Math.round((Number(returned) / rateBase) * 100) : 0;

  const isReturnSpike = returnRatePct > maxReturnRatePct;
  const exceedsThreshold = netPayoutIdr > threshold;

  const gateReasons: string[] = [];
  if (isReturnSpike) {
    gateReasons.push(`Tingkat retur ${returnRatePct}% melewati batas ${maxReturnRatePct}%.`);
  }
  if (exceedsThreshold) {
    gateReasons.push(
      `Pencairan ${formatIdr(netPayoutIdr)} melewati batas bayar otomatis ${formatIdr(threshold)}.`
    );
  }

  return {
    totalOrders,
    netValidGmvIdr: completed * avgValue,
    baseFeeIdr,
    validCommissionIdr,
    returnDeductionIdr,
    preventedLeakageIdr,
    netPayoutIdr,
    carryForwardDebtIdr,
    returnRatePct,
    gateStatus: isReturnSpike
      ? "HELD_ANOMALY"
      : exceedsThreshold
        ? "WAITING_HUMAN_APPROVAL"
        : "AUTO_QUEUE_READY",
    gateReasons,
  };
}
