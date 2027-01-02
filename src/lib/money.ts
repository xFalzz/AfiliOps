/**
 * Pure deterministic IDR financial arithmetic using BigInt.
 * Zero floating-point drift and zero LLM arithmetic.
 */

export function mulBpsRoundHalfUp(amountIdr: bigint, bps: number): bigint {
  if (amountIdr <= 0n || bps <= 0) return 0n;
  const numerator = amountIdr * BigInt(Math.round(bps));
  return (numerator + 5000n) / 10000n;
}

export function clampNonNegativePayout(rawNetIdr: bigint): {
  readonly netPayoutIdr: bigint;
  readonly carryForwardDebtIdr: bigint;
} {
  if (rawNetIdr < 0n) {
    return {
      netPayoutIdr: 0n,
      carryForwardDebtIdr: -rawNetIdr,
    };
  }
  return {
    netPayoutIdr: rawNetIdr,
    carryForwardDebtIdr: 0n,
  };
}

export function parseIdrBigInt(raw: string | number | bigint): bigint {
  if (typeof raw === "bigint") return raw;
  if (typeof raw === "number") {
    if (!Number.isFinite(raw)) return 0n;
    return BigInt(Math.round(raw));
  }
  const cleaned = raw.replace(/[^0-9-]/g, "").trim();
  if (!cleaned || cleaned === "-") return 0n;
  return BigInt(cleaned);
}

export function formatIdr(amount: bigint | number | string): string {
  const n = typeof amount === "bigint" ? Number(amount) : Number(parseIdrBigInt(amount));
  return `Rp ${Math.round(n).toLocaleString("id-ID")}`;
}
