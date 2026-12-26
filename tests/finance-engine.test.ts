import { describe, expect, it } from "vitest";
import { DEFAULT_AUTONOMY_POLICY } from "@/db/store";
import { clampNonNegativePayout, mulBpsRoundHalfUp } from "@/lib/money";
import { detectPayoutAnomalies } from "@/services/payout/anomaly-detector";
import {
  calculateDeterministicPayouts,
  generateIdempotencyKey,
  generatePayoutSlipCsv,
} from "@/services/payout/calculator";
import { parseAndCleanAffiliateCsv } from "@/services/payout/csv-parser";

describe("Deterministic Finance Engine (Zero LLM Arithmetic)", () => {
  it("computes BigInt BPS commission with half-up rounding and zero float drift", () => {
    expect(mulBpsRoundHalfUp(100_000n, 1000)).toBe(10_000n);
    expect(mulBpsRoundHalfUp(333_333n, 1000)).toBe(33_333n);
    expect(mulBpsRoundHalfUp(333_335n, 1000)).toBe(33_334n);
    expect(mulBpsRoundHalfUp(0n, 1000)).toBe(0n);
    expect(mulBpsRoundHalfUp(-50_000n, 1000)).toBe(0n);
  });

  it("clamps negative net payout to 0 and records carryForwardDebtIdr", () => {
    const res = clampNonNegativePayout(-125_000n);
    expect(res.netPayoutIdr).toBe(0n);
    expect(res.carryForwardDebtIdr).toBe(125_000n);

    const pos = clampNonNegativePayout(480_000n);
    expect(pos.netPayoutIdr).toBe(480_000n);
    expect(pos.carryForwardDebtIdr).toBe(0n);
  });

  it("deduplicates order_id, filters COMPLETED vs RETURNED/CANCELLED, and strips buyer PII", () => {
    const csv = [
      "order_id,creator_handle,order_status,order_amount_idr,postal_code,buyer_name,buyer_phone",
      "ORD-1,@salsa.fit,COMPLETED,200000,12110,Budi Santoso,081234567890",
      "ORD-1,@salsa.fit,COMPLETED,200000,12110,Budi Santoso,081234567890",
      "ORD-2,@salsa.fit,RETURNED,150000,12111,Siti Aminah,081298765432",
      "ORD-3,@salsa.fit,CANCELLED,100000,12112,Andi,081111111111",
    ].join("\n");

    const cleaned = parseAndCleanAffiliateCsv(csv);
    expect(cleaned.completedOrders).toHaveLength(1);
    expect(cleaned.returnedOrders).toHaveLength(1);
    expect(cleaned.cancelledOrders).toHaveLength(1);
    expect(cleaned.duplicateOrderIds).toEqual(["ORD-1"]);
    // Ensure buyer PII was never attached to cleaned records
    expect("buyer_name" in cleaned.completedOrders[0]!).toBe(false);
    expect("buyer_phone" in cleaned.completedOrders[0]!).toBe(false);
  });

  it("detects RETURN_SPIKE, POSTAL_BURST, and UNAPPROVED_PHASE_A anomalies", () => {
    const rows = [
      "order_id,creator_handle,order_status,order_amount_idr,postal_code",
      "O1,@dina.shop,COMPLETED,100000,16110",
      "O2,@dina.shop,COMPLETED,100000,16110",
      "O3,@dina.shop,COMPLETED,100000,16110",
      "O4,@dina.shop,RETURNED,100000,16110",
      "O5,@dina.shop,RETURNED,100000,16110",
    ].join("\n");
    const cleaned = parseAndCleanAffiliateCsv(rows);
    const anomalies = detectPayoutAnomalies({
      creatorHandle: "@dina.shop",
      cleaned,
      policy: DEFAULT_AUTONOMY_POLICY,
      phaseACleared: false,
    });
    const codes = anomalies.map((a) => a.code);
    expect(codes).toContain("RETURN_SPIKE");
    expect(codes).toContain("POSTAL_BURST");
    expect(codes).toContain("UNAPPROVED_PHASE_A");
  });

  it("calculates deterministic net payout, stable SHA-256 idempotency key, and safe CSV export", () => {
    const csv = [
      "order_id,creator_handle,order_status,order_amount_idr,postal_code",
      "O1,@salsa.fit,COMPLETED,1000000,12110",
      "O2,@salsa.fit,RETURNED,200000,12111",
    ].join("\n");
    const cleaned = parseAndCleanAffiliateCsv(csv);
    const res = calculateDeterministicPayouts({
      campaignId: "camp-1",
      creatorId: "creator-1",
      creatorHandle: "@salsa.fit",
      period: "2026-12",
      baseFeeIdr: 150_000n,
      bonusIdr: 0n,
      commissionBps: 1000,
      cleaned,
      anomalies: [],
      policy: DEFAULT_AUTONOMY_POLICY,
      phaseACleared: true,
    });

    // Base 150k + Valid 100k - Return 20k = 230k (<= 500k -> AUTO_QUEUE_READY)
    expect(res.validCommissionIdr).toBe(100_000n);
    expect(res.returnDeductionIdr).toBe(20_000n);
    expect(res.netPayoutIdr).toBe(230_000n);
    expect(res.status).toBe("AUTO_QUEUE_READY");
    expect(res.idempotencyKey).toBe(generateIdempotencyKey("camp-1", "creator-1", "2026-12"));

    // CSV formula injection defense (=, +, -, @ prefixed with single quote)
    const slip = generatePayoutSlipCsv([
      {
        batchId: "b1",
        period: "2026-12",
        creatorHandle: "=cmd|' /C calc'!A0",
        baseFeeIdr: 150_000n,
        validCommissionIdr: 100_000n,
        bonusIdr: 0n,
        returnDeductionIdr: 20_000n,
        netPayoutIdr: 230_000n,
        status: "AUTO_QUEUE_READY",
        idempotencyKey: res.idempotencyKey,
      },
    ]);
    expect(slip).toContain("'=cmd|' /C calc'!A0");
  });
});
