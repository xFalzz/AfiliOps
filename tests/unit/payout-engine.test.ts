import { describe, expect, it } from 'vitest';
import { mulBpsRoundHalfUp, parseIdrString } from '@/lib/money/idr';
import { sanitizeCsvCell } from '@/lib/security/csv-sanitizer';
import { parseAndCleanAffiliateCsv } from '@/services/payout/csv-parser';
import { detectPayoutAnomalies } from '@/services/payout/anomaly-detector';
import {
  calculateDeterministicPayouts,
  generateIdempotencyKey,
  generatePayoutSlipCsv,
} from '@/services/payout/calculator';
import { buildGoldenSandboxCsv } from '@/services/payout/golden-fixtures';
import { DEFAULT_AUTONOMY_POLICY } from '@/services/compliance/rulebooks';

describe('Fase B — Deterministic Financial Payout Engine (Zero LLM Arithmetic)', () => {
  it('computes exact bigint IDR with half-up basis point rounding', () => {
    expect(parseIdrString('Rp 150.000')).toBe(150_000n);
    expect(parseIdrString('250000')).toBe(250_000n);
    expect(() => parseIdrString('-5000')).toThrow();
    expect(() => parseIdrString('1500.50')).toThrow();

    expect(mulBpsRoundHalfUp(150_000n, 1000)).toBe(15_000n);
    expect(mulBpsRoundHalfUp(1_005n, 500)).toBe(50n);
    expect(mulBpsRoundHalfUp(1_010n, 500)).toBe(51n);
  });

  it('cleans CSV with conservative deduplication (RETURNED/CANCELLED overrides COMPLETED)', () => {
    const csv = [
      'order_id,creator_handle,order_status,order_amount_idr,commission_bps,postal_code',
      'ORD-001,@nadia,COMPLETED,Rp 200.000,1000,16680',
      'ORD-001,@nadia,RETURNED,Rp 200.000,1000,16680',
      'ORD-002,@nadia,COMPLETED,Rp 300.000,1000,16681',
      'ORD-003,@nadia,CANCELLED,Rp 100.000,1000,16682',
      'ORD-BAD,@nadia,COMPLETED,-50000,1000,16682',
    ].join('\n');

    const cleaned = parseAndCleanAffiliateCsv(csv);

    expect(cleaned.completedOrders).toHaveLength(1);
    expect(cleaned.completedOrders[0]?.orderId).toBe('ORD-002');
    expect(cleaned.returnedOrders).toHaveLength(1);
    expect(cleaned.returnedOrders[0]?.orderId).toBe('ORD-001');
    expect(cleaned.cancelledOrders).toHaveLength(1);
    expect(cleaned.duplicateOrderIds).toEqual(['ORD-001']);
    expect(cleaned.rejectedRows).toHaveLength(1);
  });

  it('detects RETURN_SPIKE, POSTAL_BURST (hashed postal code), and PHASE_A_NOT_APPROVED', () => {
    const csv = [
      'order_id,creator_handle,order_status,order_amount_idr,commission_bps,postal_code',
      'O1,@risky,COMPLETED,100000,1000,16680',
      'O2,@risky,COMPLETED,100000,1000,16680',
      'O3,@risky,COMPLETED,100000,1000,16680',
      'O4,@risky,COMPLETED,100000,1000,16680',
      'O5,@risky,COMPLETED,100000,1000,16680',
      'O6,@risky,RETURNED,100000,1000,16680',
      'O7,@risky,RETURNED,100000,1000,16680',
      'O8,@risky,RETURNED,100000,1000,16680',
    ].join('\n');

    const cleaned = parseAndCleanAffiliateCsv(csv);
    const anomalies = detectPayoutAnomalies({
      creatorHandle: '@risky',
      cleaned,
      policy: DEFAULT_AUTONOMY_POLICY,
      phaseACleared: false,
    });

    const codes = anomalies.map((a) => a.code);
    expect(codes).toContain('RETURN_SPIKE');
    expect(codes).toContain('POSTAL_BURST');
    expect(codes).toContain('PHASE_A_NOT_APPROVED');

    // UU PDP check: raw postal code '16680' must not appear verbatim in evidence
    const postalAnomaly = anomalies.find((a) => a.code === 'POSTAL_BURST');
    expect(JSON.stringify(postalAnomaly?.evidence)).not.toContain('16680');
  });

  it('calculates exact payout, clamps negative net with carryForwardDebtIdr, and enforces policy threshold', () => {
    const idempA = generateIdempotencyKey('camp-1', 'creator-1', '2026-12');
    const idempB = generateIdempotencyKey('camp-1', 'creator-1', '2026-12');
    const idempC = generateIdempotencyKey('camp-1', 'creator-1', '2027-01');
    expect(idempA).toBe(idempB);
    expect(idempA).not.toBe(idempC);

    const clamped = calculateDeterministicPayouts({
      campaignId: 'camp-1',
      creatorId: 'creator-1',
      creatorHandle: '@creator1',
      period: '2026-12',
      baseFeeIdr: 50_000n,
      bonusIdr: 0n,
      commissionBps: 1000,
      cleaned: {
        completedOrders: [],
        cancelledOrders: [],
        returnedOrders: [
          {
            orderId: 'R1',
            creatorHandle: '@creator1',
            status: 'RETURNED',
            orderAmountIdr: 1_000_000n,
            commissionBps: 1000,
            postalCodeHash: 'hash1',
          },
        ],
        duplicateOrderIds: [],
        rejectedRows: [],
        totalRawRows: 1,
      },
      anomalies: [],
      policy: DEFAULT_AUTONOMY_POLICY,
      phaseACleared: true,
    });

    expect(clamped.netPayoutIdr).toBe(0n);
    expect(clamped.carryForwardDebtIdr).toBe(50_000n);
    expect(clamped.status).toBe('AUTO_QUEUE_READY');
  });

  it('neutralizes CSV formula injection cells in exported payout slip', () => {
    expect(sanitizeCsvCell('=CMD|"/C calc"!A0')).toBe("'=CMD|\"/C calc\"!A0");
    expect(sanitizeCsvCell('+1+1')).toBe("'+1+1");
    expect(sanitizeCsvCell('@SUM(A1:A5)')).toBe("'@SUM(A1:A5)");
    expect(sanitizeCsvCell('Nadia Glow')).toBe('Nadia Glow');

    const slip = generatePayoutSlipCsv({
      batchId: 'batch-1',
      period: '2026-12',
      creatorHandle: '=HYPERLINK("http://evil")',
      baseFeeIdr: 100_000n,
      validCommissionIdr: 200_000n,
      bonusIdr: 0n,
      returnDeductionIdr: 0n,
      netPayoutIdr: 300_000n,
      idempotencyKey: 'a'.repeat(64),
      status: 'RELEASED',
    });

    expect(slip).toContain("'=HYPERLINK");
  });

  it('reproduces golden 201-order / 4-creator sandbox fixture preventing Rp 2.450.000 leakage', () => {
    const fixture = buildGoldenSandboxCsv();
    const cleaned = parseAndCleanAffiliateCsv(fixture.csv);

    expect(cleaned.totalRawRows).toBe(201);
    expect(fixture.expectedPreventedLeakageIdr).toBe(2_450_000n);

    const preventedLeakage = [...cleaned.cancelledOrders, ...cleaned.returnedOrders].reduce(
      (sum, row) => sum + mulBpsRoundHalfUp(row.orderAmountIdr, row.commissionBps),
      0n,
    );
    expect(preventedLeakage).toBe(2_450_000n);
  });
});
