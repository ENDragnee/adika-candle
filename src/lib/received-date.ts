import { z } from "zod";
import { BusinessDateKey, StartOfBusinessDate } from "./business-time";
import { FormatDate } from "./format";

// The day stock or a material delivery actually came in, which can be
// earlier than the day it was entered (the Inventory Manager was off and
// records it the next morning). Picked as a business-zone calendar day
// ("YYYY-MM-DD"); today unless another day is chosen. Client-safe.

export const ReceivedDateSchema = z
  .string()
  .regex(/^\d{4}-\d{2}-\d{2}$/, "Pick a valid date");

export function TodayDateKey(now: Date = new Date()): string {
  return BusinessDateKey(now);
}

export function IsFutureDateKey(dateKey: string, now: Date = new Date()) {
  return dateKey > TodayDateKey(now);
}

// The instant stored for a picked day: now for today (keeps the real
// time), or the start of that day for an earlier one.
export function ReceivedAtFromDateKey(
  dateKey: string | undefined,
  now: Date = new Date(),
): Date {
  if (!dateKey || dateKey === TodayDateKey(now)) return now;
  return StartOfBusinessDate(dateKey);
}

// When something actually happened, as opposed to when it was entered.
// receivedAt is set on stock and deliveries that came in; soldAt on sales
// and their SALE / SALE_USE ledger entries (src/lib/sold-date.ts). An
// entry never has both.
export interface EntryDates {
  receivedAt?: Date | null;
  soldAt?: Date | null;
  createdAt: Date;
}

// The date reports and lists file an entry (or a sale) under: its
// received or sold day when one was set, otherwise when it was recorded.
export function EffectiveDate(entry: EntryDates): Date {
  return entry.receivedAt ?? entry.soldAt ?? entry.createdAt;
}

// Ledger entries with createdAt replaced by their EffectiveDate, so date
// math written against createdAt (period buckets, opening/closing) files
// each one under the day it came in (or was sold). For reports only: the
// ledgers themselves keep the real createdAt order, so balanceAfterKg
// reads in sequence.
export function DatedByReceipt<T extends EntryDates>(entries: T[]): T[] {
  return entries.map((entry) => ({
    ...entry,
    createdAt: EffectiveDate(entry),
  }));
}

// Prisma `where` for ledger entries "dated on or after `since`" by
// EffectiveDate (received day, else sold day, else createdAt).
export function ReceivedSinceWhere(since: Date) {
  return {
    OR: [
      { receivedAt: { gte: since } },
      { receivedAt: null, soldAt: { gte: since } },
      { receivedAt: null, soldAt: null, createdAt: { gte: since } },
    ],
  };
}

// The latest EffectiveDate per key, from two grouped maxima: the latest
// receivedAt among entries that have one, and the latest createdAt among
// entries that don't. max(createdAt) alone would be wrong: a late-entered
// entry has the newest createdAt but can carry an older received day.
export function LatestEffectiveDates(
  latestReceived: { key: string; at: Date | null }[],
  latestUndated: { key: string; at: Date | null }[],
): Map<string, Date> {
  const latest = new Map<string, Date>();
  for (const { key, at } of [...latestReceived, ...latestUndated]) {
    if (!at) continue;
    const current = latest.get(key);
    if (!current || at > current) latest.set(key, at);
  }
  return latest;
}

export const ChangeReceivedDateInputSchema = z.object({
  receivedDate: ReceivedDateSchema,
});

export type ChangeReceivedDateInput = z.infer<
  typeof ChangeReceivedDateInputSchema
>;

// ", received 30 Nov 2026" when an entry was dated to an earlier day than
// it was recorded on; "" otherwise. For activity-log messages.
export function ReceivedSuffix(
  receivedAt: string | null,
  createdAt: string,
): string {
  if (!receivedAt) return "";
  const day = BusinessDateKey(new Date(receivedAt));
  if (day === BusinessDateKey(new Date(createdAt))) return "";
  return `, received ${FormatDate(receivedAt)}`;
}
