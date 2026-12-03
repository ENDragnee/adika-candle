import { BusinessDateKey } from "@/lib/business-time";
import { IsFutureDateKey, ReceivedAtFromDateKey } from "@/lib/received-date";
import { DomainError } from "@/lib/server/domain-error";
import { GetSystemSettings } from "./settings";

// Closed periods (Epic 24). Most writes are dated "now", so the ways to
// change a closed period are voiding or restoring one of its sales —
// analytics drop voided sales from the day they were made — and dating
// accepted stock or a delivery back into it (received date, 2026-12-02).
// Both are refused on or before the lock date (business time).

export function IsInLockedPeriod(
  date: Date,
  lockedThrough: string | null,
): boolean {
  return lockedThrough !== null && BusinessDateKey(date) <= lockedThrough;
}

// The received day picked for accepted stock or a material delivery
// (src/lib/received-date.ts), as the instant to store. Refused when it is
// in the future or in a closed period. `previous` is the day being
// changed, if any: moving an entry out of a closed period is refused too.
export async function ResolveReceivedAt(
  dateKey: string | undefined,
  previous: Date | null = null,
): Promise<Date> {
  const now = new Date();
  if (dateKey && IsFutureDateKey(dateKey, now)) {
    throw new DomainError(
      "The received date can't be in the future",
      400,
      "RECEIVED_DATE_IN_FUTURE",
    );
  }
  const receivedAt = ReceivedAtFromDateKey(dateKey, now);
  const { periodLock } = await GetSystemSettings();
  const locked = [receivedAt, previous].some(
    (date) => date && IsInLockedPeriod(date, periodLock.lockedThrough),
  );
  if (locked) {
    throw new DomainError(
      `The books are closed through ${periodLock.lockedThrough}, so stock can't be dated on or before then. An administrator can reopen the period on the System page.`,
      409,
      "PERIOD_LOCKED",
      { lockedThrough: periodLock.lockedThrough },
    );
  }
  return receivedAt;
}

export async function AssertPeriodOpen(
  date: Date,
  action: string,
): Promise<void> {
  const { periodLock } = await GetSystemSettings();
  if (IsInLockedPeriod(date, periodLock.lockedThrough)) {
    throw new DomainError(
      `The books are closed through ${periodLock.lockedThrough}, so you can't ${action} a sale from then. An administrator can reopen the period on the System page.`,
      409,
      "PERIOD_LOCKED",
      { lockedThrough: periodLock.lockedThrough },
    );
  }
}
