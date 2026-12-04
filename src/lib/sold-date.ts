import { z } from "zod";
import {
  AddBusinessDays,
  BusinessDateKey,
  StartOfBusinessDate,
} from "./business-time";
import { FormatDate } from "./format";
import { ReceivedDateSchema } from "./received-date";

// The day a sale actually happened, which can be earlier than the day it
// was entered (sold on the Inventory Manager's day off and recorded the
// next morning). The sale-side twin of the received date: picked as a
// business-zone day ("YYYY-MM-DD"), today unless another day is chosen,
// stored as Sale.soldAt and copied to the sale's SALE stock entry and
// SALE_USE packaging entries. Reports date a sale by EffectiveDate
// (soldAt ?? createdAt). Client-safe.

export const SoldDateSchema = ReceivedDateSchema;

export const ChangeSoldDateInputSchema = z.object({
  soldDate: SoldDateSchema,
});

export type ChangeSoldDateInput = z.infer<typeof ChangeSoldDateInputSchema>;

// Prisma \`where\` for sales (or sale ledger entries) dated within
// [gte, lt) by EffectiveDate. Either bound may be left out.
export function SoldBetweenWhere(range: { gte?: Date; lt?: Date }) {
  const bounds = {
    ...(range.gte && { gte: range.gte }),
    ...(range.lt && { lt: range.lt }),
  };
  return {
    OR: [{ soldAt: bounds }, { soldAt: null, createdAt: bounds }],
  };
}

// Sales dated on business days \`from\`..\`to\` (inclusive, "YYYY-MM-DD"),
// for the date-range filters. Null when neither day is set.
export function SoldOnDaysWhere(from?: string, to?: string) {
  if (!from && !to) return null;
  return SoldBetweenWhere({
    gte: from ? StartOfBusinessDate(from) : undefined,
    lt: to ? AddBusinessDays(StartOfBusinessDate(to), 1) : undefined,
  });
}

// ", sold 30 Nov 2026" when a sale was dated to an earlier day than it
// was recorded on; "" otherwise. For activity-log messages.
export function SoldSuffix(soldAt: string | null, createdAt: string): string {
  if (!soldAt) return "";
  const day = BusinessDateKey(new Date(soldAt));
  if (day === BusinessDateKey(new Date(createdAt))) return "";
  return `, sold ${FormatDate(soldAt)}`;
}
