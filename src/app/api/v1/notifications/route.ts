import {
  LoadInbox,
  RecordMessage,
} from "@/features/notifications/server/notification-inbox";
import {
  InboxSchema,
  RecordMessageInputSchema,
} from "@/features/notifications/validators/notification.schema";
import { CreateApiRoute } from "@/lib/api-handlers/rest.handler";

// The bell's inbox (docs/DECISIONS.md, "Notification table"): the
// signed-in user's own notifications, with stock alerts filtered to what
// they may read. Any signed-in user; every query is scoped to their id.
export const GET = CreateApiRoute({
  moduleName: "notifications",
  requiresAuth: { status: true, permission: null },
  responseSchema: InboxSchema,
  handler: async (_body, session) =>
    LoadInbox(session?.id ?? "", session?.permissions ?? []),
});

// Records a toast the user was shown. Not an activity: the toast is
// feedback on a change that is already logged.
export const POST = CreateApiRoute({
  moduleName: "notifications",
  schema: RecordMessageInputSchema,
  requiresAuth: { status: true, permission: null },
  activity: () => null,
  handler: async (body, session) => {
    await RecordMessage(session?.id ?? "", body);
    return { ok: true };
  },
});
