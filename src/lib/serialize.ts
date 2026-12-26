import type { CreatorRecord, PayoutBatchRecord } from "@/db/types";

export function serializeCreator(c: CreatorRecord) {
  return {
    ...c,
    defaultBaseFeeIdr: c.defaultBaseFeeIdr.toString(),
  };
}

export function serializePayoutBatch(b: PayoutBatchRecord) {
  return {
    ...b,
    baseFeeIdr: b.baseFeeIdr.toString(),
    grossSalesIdr: b.grossSalesIdr.toString(),
    validCommissionIdr: b.validCommissionIdr.toString(),
    bonusIdr: b.bonusIdr.toString(),
    returnDeductionIdr: b.returnDeductionIdr.toString(),
    carryForwardDebtIdr: b.carryForwardDebtIdr.toString(),
    netPayoutIdr: b.netPayoutIdr.toString(),
    preventedLeakageIdr: b.preventedLeakageIdr.toString(),
  };
}
