import type { CreatorRecord, PayoutBatchRecord } from '@/db/schema';
import { z } from 'zod';
import { ApiError } from '@/lib/errors';

const uuidSchema = z.string().uuid('Parameter ID wajib berupa UUID yang valid.');

export const canonicalPeriodSchema = z
  .string()
  .trim()
  .regex(/^\d{4}-(?:0[1-9]|1[0-2])(?:-W[1-5])?$/, 'Format period wajib YYYY-MM atau YYYY-MM-W#.');

export function assertUuidParam(rawId: string): string {
  const parsed = uuidSchema.safeParse(rawId);
  if (!parsed.success) {
    throw new ApiError(400, 'invalid_uuid', 'Parameter ID wajib berupa UUID yang valid.');
  }
  return parsed.data;
}

export function parseLimitParam(raw: string | null, defaultLimit = 50, maxLimit = 100): number {
  if (!raw) return defaultLimit;
  const trimmed = raw.trim();
  if (!/^\d+$/.test(trimmed)) return defaultLimit;
  const num = Number.parseInt(trimmed, 10);
  if (!Number.isInteger(num) || num < 1) return defaultLimit;
  return Math.min(maxLimit, num);
}

export function serializePayoutBatch(batch: PayoutBatchRecord): Record<string, unknown> {
  return {
    ...batch,
    baseFeeIdr: batch.baseFeeIdr.toString(),
    grossSalesIdr: batch.grossSalesIdr.toString(),
    validCommissionIdr: batch.validCommissionIdr.toString(),
    bonusIdr: batch.bonusIdr.toString(),
    returnDeductionIdr: batch.returnDeductionIdr.toString(),
    carryForwardDebtIdr: batch.carryForwardDebtIdr.toString(),
    netPayoutIdr: batch.netPayoutIdr.toString(),
    preventedLeakageIdr: batch.preventedLeakageIdr.toString(),
  };
}

export function serializeCreator(creator: CreatorRecord): Record<string, unknown> {
  return {
    ...creator,
    defaultBaseFeeIdr: creator.defaultBaseFeeIdr.toString(),
  };
}
