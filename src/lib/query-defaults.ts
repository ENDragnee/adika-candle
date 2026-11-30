import type { QueryClient, QueryObserverOptions } from "@tanstack/react-query";
import { type QueryKey, qk } from "./query-keys";

// Freshness per data type (docs/plans/react-query-caching.md §1),
// applied with setQueryDefaults. TanStack merges every entry whose key
// prefix matches, in this order, so a broad prefix comes first and a
// narrower one after it overrides it (raw-materials → its balances →
// its ledger). A hook's own options still win over all of these.
//
// - Catalog: changes only when a Manager edits it, and the edit
//   invalidates it, so a long staleTime costs nothing.
// - Balances: what sales and production are checked against, with two
//   people working the same stock — refetch on focus, and the bell and
//   stock summary poll while the tab is visible.
// - Ledgers: append-only, refetch on focus.
// - Analytics: computed server-side and heavy; mutations invalidate it.
// Polling never runs in a background tab (refetchIntervalInBackground
// stays false), and polled queries are `critical: false`, so a failed
// poll only toasts.

const SECOND = 1000;
const MINUTE = 60 * SECOND;

type Defaults = Pick<
  QueryObserverOptions,
  "staleTime" | "gcTime" | "refetchOnWindowFocus" | "refetchInterval"
>;

const CATALOG: Defaults = {
  staleTime: 5 * MINUTE,
  gcTime: 30 * MINUTE,
  refetchOnWindowFocus: false,
};
const BALANCE: Defaults = {
  staleTime: 15 * SECOND,
  gcTime: 5 * MINUTE,
  refetchOnWindowFocus: true,
};
const LEDGER: Defaults = {
  staleTime: 30 * SECOND,
  gcTime: 10 * MINUTE,
  refetchOnWindowFocus: true,
};
const ANALYTICS: Defaults = {
  staleTime: 2 * MINUTE,
  gcTime: 15 * MINUTE,
  refetchOnWindowFocus: false,
};

export const QUERY_DEFAULTS: { queryKey: QueryKey; defaults: Defaults }[] = [
  // Catalog and settings.
  { queryKey: qk.products.all, defaults: CATALOG },
  { queryKey: qk.categories.all, defaults: CATALOG },
  { queryKey: qk.materials.all, defaults: CATALOG },
  { queryKey: qk.roles.all, defaults: CATALOG },
  { queryKey: qk.users.all, defaults: CATALOG },
  { queryKey: qk.system.all, defaults: CATALOG },
  // Balances.
  { queryKey: qk.stock.all, defaults: BALANCE },
  { queryKey: qk.materials.balancesAll, defaults: BALANCE },
  { queryKey: qk.loans.all, defaults: BALANCE },
  { queryKey: qk.customers.all, defaults: BALANCE },
  {
    queryKey: qk.notifications.all,
    defaults: { ...BALANCE, refetchInterval: MINUTE },
  },
  { queryKey: qk.stock.summary, defaults: { refetchInterval: MINUTE } },
  // Ledgers and the activity log.
  { queryKey: qk.stock.ledgerAll, defaults: LEDGER },
  { queryKey: qk.materials.ledgerAll, defaults: LEDGER },
  { queryKey: qk.loans.transactionsAll, defaults: LEDGER },
  { queryKey: qk.sales.all, defaults: LEDGER },
  { queryKey: qk.activities.all, defaults: LEDGER },
  // Analytics.
  { queryKey: qk.analytics.all, defaults: ANALYTICS },
  {
    queryKey: qk.analytics.dashboard,
    defaults: { refetchInterval: 5 * MINUTE },
  },
  // Signed-in devices (the summary also polls, in its hook).
  {
    queryKey: qk.sessions.all,
    defaults: {
      staleTime: 30 * SECOND,
      gcTime: 5 * MINUTE,
      refetchOnWindowFocus: true,
    },
  },
];

export function ApplyQueryDefaults(queryClient: QueryClient) {
  for (const { queryKey, defaults } of QUERY_DEFAULTS) {
    queryClient.setQueryDefaults([...queryKey], defaults);
  }
}
