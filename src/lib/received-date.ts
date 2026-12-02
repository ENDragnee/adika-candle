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

// The date reports and lists file an entry under: its received day when
// one was set, otherwise when it was recorded.
export function EffectiveDate(entry: {
  receivedAt: Date | null;
  createdAt: Date;
}): Date {
  return entry.receivedAt ?? entry.createdAt;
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
