import type { Prisma } from "@/generated/prisma/client";
import { FormatShortDate } from "@/lib/format";
import { CorrectionKey, type CorrectionSubject } from "../notification-keys";
import { WriteMessage } from "./notification-inbox";

// Telling the recorder their entry was corrected (2026-12-04). The
// Inventory Manager usually entered the figure the Manager fixed; without
// this the number in their receipts list just changes. See
// docs/DECISIONS.md, "Correction notices".

export interface CorrectionNotice {
  subject: CorrectionSubject;
  subjectId: string;
  entryId: string;
  // Who entered it, and who corrected it.
  recordedById: string;
  correctedById: string;
  // "Marel", "Wax".
  itemName: string;
  // "receipt" (accepted stock) or "delivery" (a material).
  noun: string;
  // The day it came in (its effective date).
  receivedOn: Date;
  // Formatted quantities, before and after: "50 crt", "5 crt".
  from: string;
  to: string;
  reason: string;
}

// "Manager corrected your 1 Dec receipt of Marel" / "From 50 crt to 5
// crt: Typed 50 instead of 5".
export function CorrectionNoticeText(
  notice: Pick<
    CorrectionNotice,
    "itemName" | "noun" | "receivedOn" | "from" | "to" | "reason"
  > & { correctorName: string },
): { title: string; description: string } {
  return {
    title: `${notice.correctorName} corrected your ${FormatShortDate(notice.receivedOn)} ${notice.noun} of ${notice.itemName}`,
    description: `From ${notice.from} to ${notice.to}: ${notice.reason}`,
  };
}

// Writes the recorder's notice inside the correction's transaction, so it
// exists only if the correction does. Nobody is told about their own
// correction, and a recorder whose account is gone gets nothing (the row
// would fail its foreign key and undo the correction). One row per entry:
// correcting it again replaces the notice and makes it unread. Returns
// whether a notice was written.
export async function NotifyRecorderOfCorrection(
  tx: Prisma.TransactionClient,
  notice: CorrectionNotice,
): Promise<boolean> {
  if (!notice.recordedById || notice.recordedById === notice.correctedById) {
    return false;
  }
  const users = await tx.user.findMany({
    where: { id: { in: [notice.recordedById, notice.correctedById] } },
    select: { id: true, name: true },
  });
  if (!users.some((user) => user.id === notice.recordedById)) return false;
  const correctorName =
    users.find((user) => user.id === notice.correctedById)?.name || "A manager";
  await WriteMessage(tx, notice.recordedById, {
    key: CorrectionKey(notice.subject, notice.subjectId, notice.entryId),
    type: "info",
    ...CorrectionNoticeText({ ...notice, correctorName }),
  });
  return true;
}
