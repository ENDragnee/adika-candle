"use client";

import { useQuery } from "@tanstack/react-query";
import { qk } from "@/lib/query-keys";
import { AlertKey } from "../notification-store";
import { FetchStockAlerts } from "../services/notification.service";
import type { StockAlertDTO } from "../validators/stock-alert.schema";

// The alerts with their read/clear keys, computed once per fetch.
// Structural sharing keeps `keys` the same array while nothing changed,
// so the bell's prune effect doesn't re-run on every poll.
function SelectWithKeys(alerts: StockAlertDTO[]) {
  return { alerts, keys: alerts.map(AlertKey) };
}

// Under "stock" (qk.stock.alerts), so every ledger mutation and every
// alert-level change refreshes it; polled every minute while the tab is
// visible (src/lib/query-defaults.ts). The bell is on every page, so it
// is never the page's main data: a failure toasts instead of taking the
// page down.
export function useStockAlerts(enabled: boolean) {
  return useQuery({
    queryKey: qk.stock.alerts,
    queryFn: FetchStockAlerts,
    enabled,
    select: SelectWithKeys,
    meta: { critical: false, errorTitle: "Couldn't load stock alerts" },
  });
}
