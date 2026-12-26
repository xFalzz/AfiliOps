import Papa from "papaparse";
import { parseIdrBigInt } from "@/lib/money";

export interface CleanedAffiliateOrder {
  readonly orderId: string;
  readonly creatorHandle: string;
  readonly status: "COMPLETED" | "CANCELLED" | "RETURNED";
  readonly orderAmountIdr: bigint;
  readonly postalCode: string;
  readonly orderTimestamp: string;
}

export interface CleanedAffiliateCsvResult {
  readonly completedOrders: readonly CleanedAffiliateOrder[];
  readonly cancelledOrders: readonly CleanedAffiliateOrder[];
  readonly returnedOrders: readonly CleanedAffiliateOrder[];
  readonly duplicateOrderIds: readonly string[];
  readonly rejectedRowsCount: number;
  readonly uniqueCreators: readonly string[];
}

function normalizeStatus(raw: string): "COMPLETED" | "CANCELLED" | "RETURNED" | null {
  const s = raw.trim().toUpperCase();
  if (s === "COMPLETED" || s === "SELESAI" || s === "SETTLED") return "COMPLETED";
  if (s === "CANCELLED" || s === "CANCELED" || s === "BATAL") return "CANCELLED";
  if (s === "RETURNED" || s === "REFUNDED" || s === "RETUR") return "RETURNED";
  return null;
}

/**
 * Deterministic Seller Center CSV parser with PII minimization
 * (explicitly ignores buyer name, phone, and street address columns).
 */
export function parseAndCleanAffiliateCsv(csvText: string): CleanedAffiliateCsvResult {
  const parsed = Papa.parse<Record<string, string>>(csvText.trim(), {
    header: true,
    skipEmptyLines: true,
    transformHeader: (h) => h.trim().toLowerCase(),
  });

  const fields = parsed.meta.fields ?? [];
  const hasOrderCol = fields.some((f) => f === "order_id");
  const hasCreatorCol = fields.some((f) => f === "creator_handle");
  const hasStatusCol = fields.some((f) => f === "order_status" || f === "status");

  if (!hasOrderCol || !hasCreatorCol || !hasStatusCol) {
    throw new Error(
      "Header CSV wajib mengandung kolom 'order_id', 'creator_handle', dan 'order_status' (atau 'status').",
    );
  }

  const seenOrderIds = new Set<string>();
  const duplicateOrderIds: string[] = [];
  const completedOrders: CleanedAffiliateOrder[] = [];
  const cancelledOrders: CleanedAffiliateOrder[] = [];
  const returnedOrders: CleanedAffiliateOrder[] = [];
  const creatorSet = new Set<string>();
  let rejectedRowsCount = 0;

  for (const row of parsed.data) {
    const orderId = (row.order_id ?? "").trim();
    const rawCreator = (row.creator_handle ?? "").trim().toLowerCase();
    const status = normalizeStatus(row.order_status ?? row.status ?? "");
    const rawAmount = row.order_amount_idr ?? row.order_value_idr ?? "0";
    const orderAmountIdr = parseIdrBigInt(rawAmount);
    const postalCode = (row.postal_code ?? row.buyer_postal_code ?? "").trim();
    const orderTimestamp = (row.order_date ?? row.created_at ?? "").trim();

    if (!orderId || !rawCreator || !status || orderAmountIdr < 0n) {
      rejectedRowsCount += 1;
      continue;
    }

    const creatorHandle = rawCreator.startsWith("@") ? rawCreator : `@${rawCreator}`;

    if (seenOrderIds.has(orderId)) {
      duplicateOrderIds.push(orderId);
      continue;
    }
    seenOrderIds.add(orderId);
    creatorSet.add(creatorHandle);

    const item: CleanedAffiliateOrder = {
      orderId,
      creatorHandle,
      status,
      orderAmountIdr,
      postalCode,
      orderTimestamp,
    };

    if (status === "COMPLETED") completedOrders.push(item);
    else if (status === "CANCELLED") cancelledOrders.push(item);
    else returnedOrders.push(item);
  }

  return {
    completedOrders,
    cancelledOrders,
    returnedOrders,
    duplicateOrderIds,
    rejectedRowsCount,
    uniqueCreators: Array.from(creatorSet),
  };
}
