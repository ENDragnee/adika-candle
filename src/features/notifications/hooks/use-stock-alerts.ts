"use client";

import { useQuery } from "@tanstack/react-query";
import { FetchStockAlerts } from "../services/notification.service";

// Under "stock", so every ledger mutation (InvalidateLedgerQueries) and
// every alert-level change refreshes it.
export const STOCK_ALERTS_QUERY_KEY = ["stock", "alerts"] as const;

// The bell is on every page, so it is never the page's main data: a
// failure toasts instead of taking the page down.
export function useStockAlerts(enabled: boolean) {
  return useQuery({
    queryKey: STOCK_ALERTS_QUERY_KEY,
    queryFn: FetchStockAlerts,
    enabled,
    meta: { critical: false, errorTitle: "Couldn't load stock alerts" },
  });
}
