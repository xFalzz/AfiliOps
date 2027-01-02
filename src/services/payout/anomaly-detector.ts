import type { AutonomyPolicy, PayoutAnomaly } from "@/db/types";
import type { CleanedAffiliateCsvResult } from "./csv-parser";

export interface AnomalyDetectionInput {
  readonly creatorHandle: string;
  readonly cleaned: CleanedAffiliateCsvResult;
  readonly policy: AutonomyPolicy;
  readonly phaseACleared: boolean;
}

export function detectPayoutAnomalies(input: AnomalyDetectionInput): readonly PayoutAnomaly[] {
  const handle = input.creatorHandle.trim().toLowerCase();
  const completed = input.cleaned.completedOrders.filter((o) => o.creatorHandle === handle);
  const returned = input.cleaned.returnedOrders.filter((o) => o.creatorHandle === handle);
  const all = [...completed, ...returned];

  const anomalies: PayoutAnomaly[] = [];

  if (input.policy.requireApprovedPhaseAForPayout && !input.phaseACleared) {
    anomalies.push({
      code: "UNAPPROVED_PHASE_A",
      severity: "CRITICAL",
      message: "Konten Fase A belum berstatus disetujui (APPROVED_TO_PUBLISH).",
    });
  }

  const denom = completed.length + returned.length;
  if (denom > 0) {
    const returnRatePct = Math.round((returned.length / denom) * 100);
    if (returnRatePct > input.policy.maxReturnRatePct) {
      anomalies.push({
        code: "RETURN_SPIKE",
        severity: "CRITICAL",
        message: `Tingkat retur ${returnRatePct}% (${returned.length}/${denom}) melampaui ambang kebijakan ${input.policy.maxReturnRatePct}%.`,
      });
    }
  }

  // Detect postal burst clustering (>= 5 orders sharing the same postal code)
  const postalCounts = new Map<string, number>();
  for (const order of all) {
    if (!order.postalCode) continue;
    postalCounts.set(order.postalCode, (postalCounts.get(order.postalCode) ?? 0) + 1);
  }
  for (const [postal, count] of postalCounts.entries()) {
    if (count >= 5) {
      anomalies.push({
        code: "POSTAL_BURST",
        severity: "CRITICAL",
        message: `Terdeteksi ${count} pesanan dari kode pos identik (${postal}); indikasi self-buying perlu verifikasi HITL.`,
      });
      break;
    }
  }

  return anomalies;
}
