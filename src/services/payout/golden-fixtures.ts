export interface GoldenSandboxFixture {
  readonly csv: string;
  readonly totalOrders: number;
  readonly creators: readonly string[];
  readonly expectedPreventedLeakageIdr: bigint;
}

export function buildGoldenSandboxCsv(): GoldenSandboxFixture {
  const creators = ['@nadia.glow', '@ayu.beauty', '@dina.skin', '@risky.shop'] as const;
  const lines: string[] = [
    'order_id,creator_handle,order_status,order_amount_idr,commission_bps,postal_code',
  ];

  let seq = 1;

  // 152 valid COMPLETED orders across 4 creators (38 each)
  for (let i = 0; i < 152; i++) {
    const creator = creators[i % creators.length]!;
    const postal = String(16110 + (i % 40));
    lines.push(`ORD-${String(seq++).padStart(4, '0')},${creator},COMPLETED,150000,1000,${postal}`);
  }

  // 25 CANCELLED orders x Rp 500.000 x 10% = Rp 1.250.000 prevented leakage
  for (let i = 0; i < 25; i++) {
    const creator = creators[i % creators.length]!;
    const postal = String(16200 + (i % 15));
    lines.push(`ORD-${String(seq++).padStart(4, '0')},${creator},CANCELLED,500000,1000,${postal}`);
  }

  // 24 RETURNED orders x Rp 500.000 x 10% = Rp 1.200.000 prevented leakage
  // Total prevented leakage = Rp 2.450.000 across 201 rows
  for (let i = 0; i < 24; i++) {
    const creator = i < 16 ? '@risky.shop' : creators[i % creators.length]!;
    const postal = i < 10 ? '16680' : String(16300 + i);
    lines.push(`ORD-${String(seq++).padStart(4, '0')},${creator},RETURNED,500000,1000,${postal}`);
  }

  return {
    csv: lines.join('\n'),
    totalOrders: 201,
    creators,
    expectedPreventedLeakageIdr: 2_450_000n,
  };
}
