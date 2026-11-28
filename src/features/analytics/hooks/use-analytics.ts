"use client";

import { keepPreviousData, useQuery } from "@tanstack/react-query";
import { qk } from "@/lib/query-keys";
import {
  type DateRangeArgs,
  FetchBestSellers,
  FetchManagerDashboard,
  FetchProductionReport,
  FetchProfitability,
  FetchStockHealth,
} from "../services/analytics.service";
import type { ReportGranularity } from "../validators/analytics.schema";

export function useManagerDashboard() {
  return useQuery({
    queryKey: qk.analytics.dashboard,
    queryFn: FetchManagerDashboard,
  });
}

// Epic 17 — each tab's query is only `enabled` once that tab has actually
// been opened (lazy fetch per the epic doc), not one combined query on
// page load.

export function useProductionReport(
  granularity: ReportGranularity,
  offset: number,
  enabled: boolean,
  range: DateRangeArgs = {},
) {
  return useQuery({
    queryKey: qk.analytics.production(granularity, offset, range),
    queryFn: () => FetchProductionReport(granularity, offset, range),
    enabled,
    // Keep the previous period on screen while the next one loads, so
    // stepping through periods doesn't flash a skeleton.
    placeholderData: keepPreviousData,
  });
}

export function useProfitability(range: DateRangeArgs, enabled: boolean) {
  return useQuery({
    queryKey: qk.analytics.profitability(range),
    queryFn: () => FetchProfitability(range),
    enabled,
    placeholderData: keepPreviousData,
  });
}

export function useStockHealth(enabled: boolean) {
  return useQuery({
    queryKey: qk.analytics.stockHealth,
    queryFn: () => FetchStockHealth(),
    enabled,
  });
}

export function useBestSellers(range: DateRangeArgs, enabled: boolean) {
  return useQuery({
    queryKey: qk.analytics.bestSellers(range),
    queryFn: () => FetchBestSellers(range),
    enabled,
    placeholderData: keepPreviousData,
  });
}
