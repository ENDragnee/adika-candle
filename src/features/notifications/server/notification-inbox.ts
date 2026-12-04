import type { NotificationKind, Prisma } from "@/generated/prisma/client";
import { prisma } from "@/lib/prisma";
import {
  AlertKey,
  CorrectionSubjectOf,
  MESSAGE_TYPES,
  type MessageType,
} from "../notification-keys";
import { CompareLatestFirst } from "../notification-order";
import type {
  InboxDTO,
  MessageInput,
  NotificationDTO,
  RecordMessageInput,
} from "../validators/notification.schema";
import {
  STOCK_ALERT_PERMISSIONS,
  type StockAlertDTO,
} from "../validators/stock-alert.schema";
import { LoadStockAlerts } from "./stock-alerts";

// The bell's inbox, backed by the notification table (2026-11-30): read
// and cleared state lives on the server, per user, so it follows the
// user to every device. See docs/DECISIONS.md, "Notification table".

// Messages kept per user; older ones are deleted as new ones arrive.
export const MAX_MESSAGES = 50;

export interface NotificationRow {
  id: string;
  kind: NotificationKind;
  key: string;
  type: string | null;
  title: string | null;
  description: string | null;
  readAt: Date | null;
  createdAt: Date;
}

// Which alert rows to add (alerts that just appeared) and delete (alerts
// no longer live — so an item that recovers and runs low again alerts
// again, unread).
export function DiffAlertKeys(rowKeys: string[], liveKeys: string[]) {
  const rows = new Set(rowKeys);
  const live = new Set(liveKeys);
  return {
    add: liveKeys.filter((key) => !rows.has(key)),
    remove: rowKeys.filter((key) => !live.has(key)),
  };
}

function MessageTypeOf(type: string | null): MessageType {
  return MESSAGE_TYPES.includes(type as MessageType)
    ? (type as MessageType)
    : "info";
}

// Joins the uncleared rows with the live alerts: one list, latest first
// (alerts by their last stock movement, messages by when they showed;
// alerts that never moved sort last, ties keep the alerts' urgency
// order). An alert row with no live alert is skipped.
export function BuildInbox(
  alerts: StockAlertDTO[],
  rows: NotificationRow[],
): InboxDTO {
  const live = new Map(alerts.map((alert) => [AlertKey(alert), alert]));
  const items: NotificationDTO[] = [];
  for (const row of rows) {
    if (row.kind === "STOCK_ALERT") {
      const alert = live.get(row.key);
      if (!alert) continue;
      items.push({
        kind: "STOCK_ALERT",
        id: row.id,
        read: row.readAt !== null,
        alert,
      });
    } else {
      items.push({
        kind: "MESSAGE",
        id: row.id,
        read: row.readAt !== null,
        type: MessageTypeOf(row.type),
        title: row.title ?? "",
        description: row.description,
        at: row.createdAt.toISOString(),
        link: CorrectionSubjectOf(row.key),
      });
    }
  }
  const urgency = new Map(alerts.map((alert, index) => [alert.id, index]));
  const timeOf = (item: NotificationDTO) =>
    item.kind === "STOCK_ALERT" ? item.alert.at : item.at;
  items.sort(
    (a, b) =>
      CompareLatestFirst(timeOf(a), timeOf(b)) ||
      (a.kind === "STOCK_ALERT" && b.kind === "STOCK_ALERT"
        ? (urgency.get(a.alert.id) ?? 0) - (urgency.get(b.alert.id) ?? 0)
        : 0),
  );
  return { items, unread: items.filter((item) => !item.read).length };
}

// Brings the user's alert rows in line with the live alerts. Writes only
// when something changed, so the bell's minute poll is a read.
async function SyncAlertRows(userId: string, liveKeys: string[]) {
  const rows = await prisma.notification.findMany({
    where: { userId, kind: "STOCK_ALERT" },
    select: { key: true },
  });
  const { add, remove } = DiffAlertKeys(
    rows.map((row) => row.key),
    liveKeys,
  );
  if (add.length === 0 && remove.length === 0) return;
  await prisma.$transaction([
    prisma.notification.deleteMany({
      where: { userId, kind: "STOCK_ALERT", key: { in: remove } },
    }),
    prisma.notification.createMany({
      data: add.map((key) => ({ userId, kind: "STOCK_ALERT", key })),
      skipDuplicates: true,
    }),
  ]);
}

export async function LoadInbox(
  userId: string,
  permissions: string[],
): Promise<InboxDTO> {
  const canSeeAlerts = STOCK_ALERT_PERMISSIONS.some((permission) =>
    permissions.includes(permission),
  );
  const alerts = canSeeAlerts ? await LoadStockAlerts(permissions) : [];
  await SyncAlertRows(userId, alerts.map(AlertKey));
  const rows = await prisma.notification.findMany({
    where: { userId, clearedAt: null },
    orderBy: [{ createdAt: "desc" }, { id: "desc" }],
  });
  return BuildInbox(alerts, rows);
}

// Records a toast the user was shown.
export async function RecordMessage(userId: string, input: RecordMessageInput) {
  await WriteMessage(prisma, userId, input);
}

// Writes a message row. A repeat of the same key moves back to the top,
// unread, even if it was cleared. Keeps the newest MAX_MESSAGES. Takes
// the transaction when the message is part of a change (a correction
// notice), so it is written only if the change is.
export async function WriteMessage(
  db: Prisma.TransactionClient,
  userId: string,
  input: MessageInput,
) {
  const fields = {
    type: input.type,
    title: input.title,
    description: input.description,
    readAt: null,
    clearedAt: null,
    createdAt: new Date(),
  };
  await db.notification.upsert({
    where: { userId_key: { userId, key: input.key } },
    create: { userId, kind: "MESSAGE", key: input.key, ...fields },
    update: fields,
  });
  const stale = await db.notification.findMany({
    where: { userId, kind: "MESSAGE" },
    orderBy: [{ createdAt: "desc" }, { id: "desc" }],
    skip: MAX_MESSAGES,
    select: { id: true },
  });
  if (stale.length > 0) {
    await db.notification.deleteMany({
      where: { id: { in: stale.map((row) => row.id) } },
    });
  }
}

export async function MarkNotificationsRead(userId: string, ids: string[]) {
  await prisma.notification.updateMany({
    where: { userId, id: { in: ids }, readAt: null },
    data: { readAt: new Date() },
  });
}

// Messages are deleted. Alerts are hidden (and read) until their status
// changes or they stop being live — the row must stay to remember that.
export async function ClearNotifications(userId: string, ids: string[]) {
  const now = new Date();
  await prisma.$transaction([
    prisma.notification.deleteMany({
      where: { userId, id: { in: ids }, kind: "MESSAGE" },
    }),
    prisma.notification.updateMany({
      where: { userId, id: { in: ids }, kind: "STOCK_ALERT", readAt: null },
      data: { readAt: now },
    }),
    prisma.notification.updateMany({
      where: { userId, id: { in: ids }, kind: "STOCK_ALERT", clearedAt: null },
      data: { clearedAt: now },
    }),
  ]);
}
