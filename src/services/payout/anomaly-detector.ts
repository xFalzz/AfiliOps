import type { AutonomyPolicy, PayoutAnomaly } from '@/db/schema';
import type { CleanedAffiliateCsvResult, CleanedAffiliateOrder } from './csv-parser';

export interface DetectAnomaliesInput {
  readonly creatorHandle: string;
  readonly cleaned: CleanedAffiliateCsvResult;
  readonly policy: AutonomyPolicy;
  readonly phaseACleared: boolean;
}

function filterCreatorOrders(
  orders: readonly CleanedAffiliateOrder[],
  creatorHandle: string,
): readonly CleanedAffiliateOrder[] {
  const target = creatorHandle.trim().toLowerCase();
  return orders.filter((item) => item.creatorHandle === target);
}

export function detectPayoutAnomalies(input: DetectAnomaliesInput): readonly PayoutAnomaly[] {
  const anomalies: PayoutAnomaly[] = [];
  const completed = filterCreatorOrders(input.cleaned.completedOrders, input.creatorHandle);
  const returned = filterCreatorOrders(input.cleaned.returnedOrders, input.creatorHandle);
  const cancelled = filterCreatorOrders(input.cleaned.cancelledOrders, input.creatorHandle);

  const denominator = completed.length + returned.length;
  const returnRateBps =
    denominator > 0 ? Math.round((returned.length * 10_000) / denominator) : 0;

  if (denominator > 0 && returnRateBps >= input.policy.returnSpikeThresholdBps) {
    anomalies.push({
      code: 'RETURN_SPIKE',
      severity: 'CRITICAL',
      message: `Lonjakan retur terdeteksi (${(returnRateBps / 100).toFixed(2)}% melampaui ambang ${(input.policy.returnSpikeThresholdBps / 100).toFixed(2)}%).`,
      evidence: {
        returnRateBps,
        thresholdBps: input.policy.returnSpikeThresholdBps,
        returnedCount: returned.length,
        evaluatedOrders: denominator,
      },
    });
  }

  const postalCounts = new Map<string, number>();
  for (const order of [...completed, ...returned, ...cancelled]) {
    if (order.postalCodeHash === 'unknown') continue;
    postalCounts.set(order.postalCodeHash, (postalCounts.get(order.postalCodeHash) ?? 0) + 1);
  }

  for (const [postalHash, count] of postalCounts.entries()) {
    if (count >= input.policy.postalBurstThreshold) {
      anomalies.push({
        code: 'POSTAL_BURST',
        severity: 'WARNING',
        message: `Konsentrasi pesanan tidak wajar (${count} order pada 1 kode pos ter-hash).`,
        evidence: {
          postalHashPrefix: postalHash.slice(0, 12),
          orderCount: count,
          threshold: input.policy.postalBurstThreshold,
        },
      });
    }
  }

  if (input.policy.requireApprovedPhaseAForPayout && !input.phaseACleared) {
    anomalies.push({
      code: 'PHASE_A_NOT_APPROVED',
      severity: 'CRITICAL',
      message: 'Kreator belum memiliki konten yang lulus audit kepatuhan Fase A pada kampanye ini.',
      evidence: { phaseACleared: false },
    });
  }

  if (input.cleaned.duplicateOrderIds.length > 0) {
    const creatorOrderIds = new Set(
      [...completed, ...returned, ...cancelled].map((o) => o.orderId),
    );
    const matchingDupes = input.cleaned.duplicateOrderIds.filter((id) => creatorOrderIds.has(id));
    if (matchingDupes.length > 0) {
      anomalies.push({
        code: 'DUPLICATE_ORDER_ATTEMPT',
        severity: 'WARNING',
        message: `Ditemukan ${matchingDupes.length} order_id ganda dalam ekspor CSV.`,
        evidence: { duplicateCount: matchingDupes.length },
      });
    }
  }

  return anomalies;
}
