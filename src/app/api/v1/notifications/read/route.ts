import { MarkNotificationsRead } from "@/features/notifications/server/notification-inbox";
import { NotificationIdsInputSchema } from "@/features/notifications/validators/notification.schema";
import { CreateApiRoute } from "@/lib/api-handlers/rest.handler";

// Marks the given notifications read — only the caller's own.
export const POST = CreateApiRoute({
  moduleName: "notifications",
  schema: NotificationIdsInputSchema,
  requiresAuth: { status: true, permission: null },
  activity: () => null,
  handler: async (body, session) => {
    await MarkNotificationsRead(session?.id ?? "", body.ids);
    return { ok: true };
  },
});
