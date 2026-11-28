import { LoadStockAlerts } from "@/features/notifications/server/stock-alerts";
import {
  STOCK_ALERT_PERMISSIONS,
  StockAlertListSchema,
} from "@/features/notifications/validators/stock-alert.schema";
import { CreateApiRoute } from "@/lib/api-handlers/rest.handler";

// The notification bell's stock alerts, derived from live balances (see
// docs/DECISIONS.md, 2026-11-28 "Notification center"). Filtered to what
// the viewer may read.
export const GET = CreateApiRoute({
  moduleName: "notifications.stock-alerts",
  requiresAuth: { status: true, permission: STOCK_ALERT_PERMISSIONS },
  responseSchema: StockAlertListSchema,
  handler: async (_body, session) =>
    LoadStockAlerts(session?.permissions ?? []),
});
