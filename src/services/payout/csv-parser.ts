import Papa from 'papaparse';
import { ApiError } from '@/lib/errors';
import { parseIdrString } from '@/lib/money/idr';
import { hashIdentifier } from '@/lib/security/redactor';

export type OrderStatus = 'COMPLETED' | 'CANCELLED' | 'RETURNED';

export interface CleanedAffiliateOrder {
  readonly orderId: string;
  readonly creatorHandle: string;
  readonly status: OrderStatus;
  readonly orderAmountIdr: bigint;
  readonly commissionBps: number;
  readonly postalCodeHash: string;
}

export interface RejectedCsvRow {
  readonly rowIndex: number;
  readonly reason: string;
}

export interface CleanedAffiliateCsvResult {
  readonly totalRawRows: number;
  readonly completedOrders: readonly CleanedAffiliateOrder[];
  readonly cancelledOrders: readonly CleanedAffiliateOrder[];
  readonly returnedOrders: readonly CleanedAffiliateOrder[];
  readonly duplicateOrderIds: readonly string[];
  readonly rejectedRows: readonly RejectedCsvRow[];
}

export const MAX_CSV_ROWS = 10_000;

const STATUS_PRECEDENCE: Readonly<Record<OrderStatus, number>> = {
  COMPLETED: 1,
  CANCELLED: 2,
  RETURNED: 3,
};

function normalizeStatus(raw: string | undefined): OrderStatus | null {
  const val = (raw ?? '').trim().toUpperCase();
  if (val === 'COMPLETED' || val === 'SELESAI' || val === 'SETTLED') return 'COMPLETED';
  if (val === 'CANCELLED' || val === 'CANCELED' || val === 'BATAL') return 'CANCELLED';
  if (val === 'RETURNED' || val === 'REFUNDED' || val === 'RETUR') return 'RETURNED';
  return null;
}

function pickField(row: Record<string, string>, keys: readonly string[]): string {
  for (const key of keys) {
    const val = row[key];
    if (val !== undefined && val.trim() !== '') {
      return val.trim();
    }
  }
  return '';
}

function parseSingleRow(
  row: Record<string, string>,
  rowIndex: number,
):
  | { readonly ok: true; readonly order: CleanedAffiliateOrder }
  | { readonly ok: false; readonly error: RejectedCsvRow } {
  const orderId = pickField(row, ['order_id', 'Order ID', 'id_pesanan']);
  const creatorHandle = pickField(row, ['creator_handle', 'Creator', 'affiliate_handle']);
  const status = normalizeStatus(pickField(row, ['order_status', 'Status', 'status']));
  const rawAmount = pickField(row, ['order_amount_idr', 'Order Amount', 'gmv_idr']);
  const rawBps = pickField(row, ['commission_bps', 'Commission Bps']);
  const rawPostal = pickField(row, ['postal_code', 'Postal Code', 'kode_pos']);

  if (!orderId || !creatorHandle || status === null || !rawAmount) {
    return {
      ok: false,
      error: {
        rowIndex,
        reason:
          'Kolom wajib (order_id, creator_handle, order_status, order_amount_idr) tidak lengkap atau tidak valid.',
      },
    };
  }

  let orderAmountIdr: bigint;
  try {
    orderAmountIdr = parseIdrString(rawAmount);
  } catch (err) {
    return {
      ok: false,
      error: {
        rowIndex,
        reason: err instanceof Error ? err.message : 'Nominal order tidak valid.',
      },
    };
  }

  let commissionBps = 1000;
  if (rawBps !== '') {
    if (!/^\d+$/.test(rawBps)) {
      return {
        ok: false,
        error: { rowIndex, reason: 'commission_bps harus bilangan bulat tanpa pecahan/sufiks.' },
      };
    }
    commissionBps = Number.parseInt(rawBps, 10);
    if (!Number.isInteger(commissionBps) || commissionBps < 0 || commissionBps > 10_000) {
      return {
        ok: false,
        error: { rowIndex, reason: 'commission_bps harus bilangan bulat 0..10000.' },
      };
    }
  }

  return {
    ok: true,
    order: {
      orderId,
      creatorHandle: creatorHandle.toLowerCase(),
      status,
      orderAmountIdr,
      commissionBps,
      postalCodeHash: rawPostal ? hashIdentifier(rawPostal, 'postal-uupdp') : 'unknown',
    },
  };
}

export function parseAndCleanAffiliateCsv(csvText: string): CleanedAffiliateCsvResult {
  const parsed = Papa.parse<Record<string, string>>(csvText, {
    header: true,
    skipEmptyLines: true,
    transformHeader: (h) => h.trim(),
  });

  if (parsed.data.length > MAX_CSV_ROWS) {
    throw new ApiError(
      400,
      'csv_row_limit_exceeded',
      `Jumlah baris CSV melebihi batas maksimal ${MAX_CSV_ROWS} baris.`,
    );
  }

  const deduped = new Map<string, CleanedAffiliateOrder>();
  const duplicateSet = new Set<string>();
  const rejectedRows: RejectedCsvRow[] = parsed.errors.map((err) => ({
    rowIndex: (err.row ?? 0) + 1,
    reason: `CSV parse error: ${err.message}`,
  }));

  for (const [idx, rawRow] of parsed.data.entries()) {
    const result = parseSingleRow(rawRow, idx + 1);
    if (!result.ok) {
      rejectedRows.push(result.error);
      continue;
    }

    const incoming = result.order;
    const existing = deduped.get(incoming.orderId);
    if (existing !== undefined) {
      duplicateSet.add(incoming.orderId);
      if (existing.creatorHandle !== incoming.creatorHandle) {
        rejectedRows.push({
          rowIndex: idx + 1,
          reason: `Duplikat order_id ${incoming.orderId} lintas kreator ditolak.`,
        });
        continue;
      }

      const incomingRank = STATUS_PRECEDENCE[incoming.status];
      const existingRank = STATUS_PRECEDENCE[existing.status];
      if (incomingRank > existingRank) {
        deduped.set(incoming.orderId, incoming);
      } else if (
        incomingRank === existingRank &&
        incoming.status === 'RETURNED' &&
        incoming.orderAmountIdr > existing.orderAmountIdr
      ) {
        deduped.set(incoming.orderId, incoming);
      }
    } else {
      deduped.set(incoming.orderId, incoming);
    }
  }

  const completedOrders: CleanedAffiliateOrder[] = [];
  const cancelledOrders: CleanedAffiliateOrder[] = [];
  const returnedOrders: CleanedAffiliateOrder[] = [];

  for (const order of deduped.values()) {
    if (order.status === 'COMPLETED') completedOrders.push(order);
    else if (order.status === 'CANCELLED') cancelledOrders.push(order);
    else returnedOrders.push(order);
  }

  return {
    totalRawRows: parsed.data.length,
    completedOrders,
    cancelledOrders,
    returnedOrders,
    duplicateOrderIds: Array.from(duplicateSet),
    rejectedRows,
  };
}
