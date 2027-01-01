import assert from "node:assert/strict";
import { test } from "node:test";
import { calculateDeterministicEscrow, formatIdr, type EscrowInput } from "./escrow.ts";
import { PHASE_B_PRESETS, UMKM_RULEBOOKS, WORKFLOW_STEPS } from "./landing-data.ts";

function preset(id: string): EscrowInput {
  const found = PHASE_B_PRESETS.find((item) => item.id === id);
  assert.ok(found, `preset ${id} tidak ada`);
  return { ...found.values, avgDroppedOrderValueIdr: found.values.avgDroppedOrderValueIdr ?? 0 };
}

test("preset proposal sama dengan data uji backend: 201 order, kebocoran Rp 2.450.000", () => {
  const result = calculateDeterministicEscrow(preset("proposal"));
  assert.equal(result.totalOrders, 201);
  assert.equal(result.preventedLeakageIdr, 2_450_000n);
  // Order selesai 152 x Rp 150.000 x 10% = Rp 2.280.000. Retur 24 x Rp 500.000 x 10% = Rp 1.200.000.
  assert.equal(result.validCommissionIdr, 2_280_000n);
  assert.equal(result.returnDeductionIdr, 1_200_000n);
  assert.equal(result.returnRatePct, 14);
  assert.equal(result.netPayoutIdr, 2_030_000n);
  assert.equal(result.gateStatus, "WAITING_HUMAN_APPROVAL");
});

test("preset normal masuk antrean bayar otomatis", () => {
  const result = calculateDeterministicEscrow(preset("normal"));
  assert.equal(result.netPayoutIdr, 396_500n);
  assert.equal(result.gateStatus, "AUTO_QUEUE_READY");
});

test("komisi order retur dipotong dari pencairan; order batal tidak", () => {
  const base: EscrowInput = {
    completedOrders: 10,
    cancelledOrders: 0,
    returnedOrders: 0,
    avgOrderValueIdr: 500_000,
    avgDroppedOrderValueIdr: 500_000,
    commissionBps: 1000,
    baseFeeIdr: 1_000_000,
    hitlThresholdIdr: 50_000_000,
  };
  assert.equal(calculateDeterministicEscrow(base).netPayoutIdr, 1_500_000n);
  const withCancelled = calculateDeterministicEscrow({ ...base, cancelledOrders: 4 });
  assert.equal(withCancelled.netPayoutIdr, 1_500_000n);
  assert.equal(withCancelled.returnRatePct, 0);
  const withReturned = calculateDeterministicEscrow({ ...base, returnedOrders: 2 });
  assert.equal(withReturned.netPayoutIdr, 1_400_000n);
  assert.equal(withReturned.preventedLeakageIdr, 100_000n);
});

test("pencairan tidak negatif; sisa potongan menjadi saldo terbawa", () => {
  const result = calculateDeterministicEscrow({
    completedOrders: 1,
    cancelledOrders: 0,
    returnedOrders: 9,
    avgOrderValueIdr: 100_000,
    avgDroppedOrderValueIdr: 100_000,
    commissionBps: 1000,
    baseFeeIdr: 0,
    hitlThresholdIdr: 500_000,
  });
  assert.equal(result.netPayoutIdr, 0n);
  assert.equal(result.carryForwardDebtIdr, 80_000n);
});

test("ambang retur 25% memakai pembulatan seperti backend", () => {
  const input: EscrowInput = {
    completedOrders: 77,
    cancelledOrders: 0,
    returnedOrders: 23,
    avgOrderValueIdr: 100_000,
    avgDroppedOrderValueIdr: 100_000,
    commissionBps: 1000,
    baseFeeIdr: 0,
    hitlThresholdIdr: 50_000_000,
  };
  // 23/100 = 23% -> aman; 24/99 = 24.24% -> aman; 25/99 = 25.25% dibulatkan 25 -> aman; 26/98 = 26.5% -> ditahan.
  assert.equal(calculateDeterministicEscrow(input).gateStatus, "AUTO_QUEUE_READY");
  assert.equal(calculateDeterministicEscrow({ ...input, completedOrders: 76 }).gateStatus, "AUTO_QUEUE_READY");
  assert.equal(calculateDeterministicEscrow({ ...input, completedOrders: 75 }).gateStatus, "AUTO_QUEUE_READY");
  const spike = calculateDeterministicEscrow(preset("spike"));
  assert.equal(spike.returnRatePct, 31);
  assert.equal(spike.gateStatus, "HELD_ANOMALY");
});

test("tanpa order: pencairan nol", () => {
  const result = calculateDeterministicEscrow({
    completedOrders: 0,
    cancelledOrders: 0,
    returnedOrders: 0,
    avgOrderValueIdr: 100_000,
    avgDroppedOrderValueIdr: 100_000,
    commissionBps: 1000,
    baseFeeIdr: 200_000,
    hitlThresholdIdr: 500_000,
  });
  assert.equal(result.netPayoutIdr, 0n);
  assert.equal(result.returnRatePct, 0);
  assert.equal(result.gateStatus, "AUTO_QUEUE_READY");
});

test("format Rupiah", () => {
  assert.equal(formatIdr(2_450_000n), "Rp 2.450.000");
  assert.equal(formatIdr(-15_000n), "-Rp 15.000");
  assert.equal(formatIdr(0n), "Rp 0");
});

test("kode aturan dan teks landing cocok dengan backend", () => {
  assert.deepEqual(
    UMKM_RULEBOOKS.map((rule) => rule.ruleCode),
    ["BPOM_OVERCLAIM_PERMANENT", "FNB_DISEASE_CURE_CLAIM", "FASHION_MISLEADING_MATERIAL"]
  );
  const allCopy = JSON.stringify([PHASE_B_PRESETS, UMKM_RULEBOOKS, WORKFLOW_STEPS]);
  for (const jargon of ["MISSING_BPOM_DISCLAIMER", "teruji dermatologis", "20%", ":3000", ":8001", ":8000"]) {
    assert.equal(allCopy.includes(jargon), false, `masih ada: ${jargon}`);
  }
});
