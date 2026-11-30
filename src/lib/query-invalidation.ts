import type { QueryClient } from "@tanstack/react-query";
import { type QueryKey, qk } from "./query-keys";

// Which queries each kind of mutation makes stale
// (docs/plans/react-query-caching.md §4). This table is the invalidation
// map: mutation hooks name a group instead of listing keys, so a new
// mutation can't forget one. Keys are prefix-matched. Every group
// includes the activity log, since the API logs every mutation
// (CreateApiRoute).
export const INVALIDATION_GROUPS = {
  // Record, void or restore a sale: stock, its packaging, the customer's
  // balance and every report.
  sale: [
    qk.sales.all,
    qk.stock.all,
    qk.notifications.all,
    qk.materials.balancesAll,
    qk.materials.ledgerAll,
    qk.customers.all,
    qk.loans.all,
    qk.analytics.all,
    qk.activities.all,
  ],
  // Accept stock (uses wax) or count finished stock.
  production: [
    qk.stock.all,
    qk.notifications.all,
    qk.materials.all,
    qk.analytics.all,
    qk.activities.all,
  ],
  // A material delivery or count, or a catalog change (name, alert level,
  // active).
  material: [
    qk.materials.all,
    qk.notifications.all,
    qk.analytics.all,
    qk.activities.all,
  ],
  // A loan repayment or advance.
  loan: [
    qk.loans.all,
    qk.customers.all,
    qk.analytics.dashboard,
    qk.activities.all,
  ],
  // Create or edit a product (its alert level and packet included).
  product: [
    qk.products.all,
    qk.materials.all,
    qk.stock.all,
    qk.notifications.all,
    qk.analytics.all,
    qk.activities.all,
  ],
  // A new price or cost.
  pricing: [
    qk.products.all,
    qk.analytics.profitabilityAll,
    qk.analytics.dashboard,
    qk.activities.all,
  ],
  category: [qk.categories.all, qk.products.all, qk.activities.all],
  customer: [qk.customers.all, qk.loans.accountsAll, qk.activities.all],
  user: [qk.users.all, qk.activities.all],
  role: [qk.roles.all, qk.users.all, qk.activities.all],
  session: [qk.sessions.all, qk.activities.all],
  system: [qk.system.all, qk.activities.all],
} satisfies Record<string, readonly QueryKey[]>;

export type InvalidationGroup = keyof typeof INVALIDATION_GROUPS;

export function Invalidate(queryClient: QueryClient, group: InvalidationGroup) {
  for (const queryKey of INVALIDATION_GROUPS[group]) {
    queryClient.invalidateQueries({ queryKey: [...queryKey] });
  }
}
