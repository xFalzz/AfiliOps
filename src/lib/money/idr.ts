const BPS_DENOMINATOR = 10_000n;
const HALF_BPS_DENOMINATOR = 5_000n;
const MAX_SAFE_ORDER_IDR = 1_000_000_000_000n; // Rp 1 triliun upper sanity bound (far below PG BIGINT max)

const PLAIN_DIGITS_PATTERN = /^\d+$/;
const INDONESIAN_THOUSANDS_PATTERN = /^\d{1,3}(?:\.\d{3})+$/;

export function parseIdrString(raw: string | number | bigint): bigint {
  if (typeof raw === 'bigint') {
    if (raw < 0n || raw > MAX_SAFE_ORDER_IDR) {
      throw new RangeError('Nominal Rupiah di luar batas valid.');
    }
    return raw;
  }

  if (typeof raw === 'number') {
    if (!Number.isSafeInteger(raw) || raw < 0) {
      throw new RangeError('Nominal Rupiah harus bilangan bulat non-negatif.');
    }
    const big = BigInt(raw);
    if (big > MAX_SAFE_ORDER_IDR) {
      throw new RangeError('Nominal Rupiah melebihi batas maksimal.');
    }
    return big;
  }

  const trimmed = raw.trim();
  if (trimmed === '' || trimmed.startsWith('-')) {
    throw new RangeError('Nominal Rupiah wajib bilangan bulat non-negatif.');
  }

  const withoutCurrency = trimmed.replace(/^(?:rp\.?|idr)\s*/i, '').trim();
  if (!PLAIN_DIGITS_PATTERN.test(withoutCurrency) && !INDONESIAN_THOUSANDS_PATTERN.test(withoutCurrency)) {
    throw new RangeError('Format nominal Rupiah tidak valid (hanya bilangan bulat IDR).');
  }

  const digitsOnly = withoutCurrency.replace(/\./g, '');
  const parsed = BigInt(digitsOnly);
  if (parsed > MAX_SAFE_ORDER_IDR) {
    throw new RangeError('Nominal Rupiah melebihi batas maksimal.');
  }

  return parsed;
}

export function mulBpsRoundHalfUp(amountIdr: bigint, bps: number): bigint {
  if (amountIdr < 0n) {
    throw new RangeError('Nominal dasar tidak boleh negatif.');
  }
  if (!Number.isInteger(bps) || bps < 0 || bps > 10_000) {
    throw new RangeError('Basis points harus integer 0..10000.');
  }
  return (amountIdr * BigInt(bps) + HALF_BPS_DENOMINATOR) / BPS_DENOMINATOR;
}

export function clampNonNegativePayout(rawNetIdr: bigint): {
  readonly netPayoutIdr: bigint;
  readonly carryForwardDebtIdr: bigint;
} {
  if (rawNetIdr >= 0n) {
    return { netPayoutIdr: rawNetIdr, carryForwardDebtIdr: 0n };
  }
  return { netPayoutIdr: 0n, carryForwardDebtIdr: -rawNetIdr };
}
