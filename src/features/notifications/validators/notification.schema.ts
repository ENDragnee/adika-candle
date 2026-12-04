import { z } from "zod";
import { MESSAGE_TYPES, TOAST_KEY_PREFIX } from "../notification-keys";
import { StockAlertSchema } from "./stock-alert.schema";

// One row of the bell (GET /api/v1/notifications). A stock alert carries
// the live alert; a message carries the toast it records.
export const NotificationSchema = z.discriminatedUnion("kind", [
  z.object({
    kind: z.literal("STOCK_ALERT"),
    id: z.string(),
    read: z.boolean(),
    alert: StockAlertSchema,
  }),
  z.object({
    kind: z.literal("MESSAGE"),
    id: z.string(),
    read: z.boolean(),
    type: z.enum(MESSAGE_TYPES),
    title: z.string(),
    description: z.string().nullable(),
    // When it showed (ISO).
    at: z.string(),
    // A correction notice's product or material: the bell links to it.
    link: z
      .object({
        subject: z.enum(["PRODUCT", "MATERIAL"]),
        subjectId: z.string(),
      })
      .nullable(),
  }),
]);

export type NotificationDTO = z.infer<typeof NotificationSchema>;

// The bell's whole inbox: everything not cleared, latest first.
export const InboxSchema = z.object({
  items: z.array(NotificationSchema),
  unread: z.number().int().nonnegative(),
});

export type InboxDTO = z.infer<typeof InboxSchema>;

// A toast to record (POST /api/v1/notifications).
export const RecordMessageInputSchema = z.object({
  key: z.string().startsWith(TOAST_KEY_PREFIX).max(500),
  type: z.enum(MESSAGE_TYPES),
  title: z.string().trim().min(1).max(500),
  description: z.string().max(2000).nullable(),
});

export type RecordMessageInput = z.infer<typeof RecordMessageInputSchema>;

// A message row as the server writes it: a toast, or a notice the server
// raises itself (a correction, keyed "correction:…").
export type MessageInput = Omit<RecordMessageInput, "key"> & { key: string };

// Which rows to mark read or clear: the ones the bell is showing, so an
// alert that appeared after it rendered is never cleared unseen.
export const NotificationIdsInputSchema = z.object({
  ids: z.array(z.string()).min(1).max(500),
});

export type NotificationIdsInput = z.infer<typeof NotificationIdsInputSchema>;
