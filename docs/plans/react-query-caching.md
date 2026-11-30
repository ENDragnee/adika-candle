# React Query caching and freshness — plan

Status: **approved and implemented 2026-11-28** (`src/lib/query-keys.ts`,
`src/lib/query-invalidation.ts`, `src/lib/query-defaults.ts`). The
optional Record Sale packaging pre-check in §5 is not built yet. The
error rules it builds on are in `src/lib/error-policy.ts` and
`docs/DECISIONS.md` (2026-11-28, "Error notifications").

Today every query uses one default (`QueryProvider`): `staleTime` 30 s,
`gcTime` 5 min (TanStack default), `refetchOnWindowFocus: false`, retry
twice except 4xx. Keys are ad-hoc arrays per feature hook, and mutations
invalidate by prefix (`InvalidateLedgerQueries` for anything that moves
stock or money).

## 1. Freshness per data type

| Data type | Examples (key prefix) | `staleTime` | `gcTime` | Focus refetch | Interval |
|---|---|---|---|---|---|
| Catalog | `products`, `categories`, `raw-materials` (catalog list/detail), `roles`, `users` | 5 min | 30 min | no | — |
| Settings / flags | `system` | 5 min | 30 min | no | — |
| Balances | `stock` (balances, summary, alerts), `raw-materials/balances`, `loans/accounts`, `customers` (balance) | 15 s | 5 min | **yes** | alerts + stock summary: 60 s while the tab is visible |
| Ledgers | `stock/ledger`, `raw-materials/ledger`, `loans/transactions`, `sales` list | 30 s | 10 min | yes | — |
| Activity log | `activities` | 30 s | 10 min | yes | — |
| Analytics | `analytics/*` (dashboard, production, profitability, stock health, best sellers) | 2 min | 15 min | no | dashboard: 5 min while visible |
| Sessions | `sessions` | 30 s | 5 min | yes | 60 s (already) |

Why: catalog rows change only when a Manager edits them, and those edits
invalidate their own keys, so a long `staleTime` costs nothing. Balances
are what sales and production are checked against; two people work the
same stock, so balances must refetch on focus and the bell/summary poll
gently. Analytics is computed server-side and heavy — keep it cached and
let mutations invalidate it.

`refetchIntervalInBackground` stays false everywhere (no polling hidden
tabs). Polling queries are `critical: false`, so a failed poll only
toasts once (NotifyError dedupes by title + message).

## 2. Paginated and filtered lists

`placeholderData: keepPreviousData` on every list whose params change
from the UI: sales (already), loan accounts (already), stock balances,
material balances, materials catalog, products, categories, customers,
users, activities (cursor pages), stock/material/loan ledgers. Analytics
already keeps the previous range (`placeholderData: (previous) =>
previous`); switch to `keepPreviousData` for one idiom. Pair it with the
existing `isFetching` dimming (`opacity-70`) so stale rows read as stale.

## 3. Query-key factory

One file, `src/lib/query-keys.ts`, replacing the per-hook constants (each
hook re-exports from it during the move):

```ts
export const qk = {
  products: {
    all: ["products"] as const,
    list: (p: ProductsQueryParams) => ["products", "list", p] as const,
    detail: (id: string) => ["products", "detail", id] as const,
    prices: (id: string) => ["products", "detail", id, "prices"] as const,
    costs: (id: string) => ["products", "detail", id, "costs"] as const,
  },
  categories: { all: ["categories"], list: (p) => [...] },
  materials: {
    all: ["raw-materials"],
    list: (p) => ["raw-materials", "list", p],
    detail: (id) => ["raw-materials", "detail", id],
    balances: (p) => ["raw-materials", "balances", p],
    ledger: (id, p) => ["raw-materials", "ledger", id, p],
  },
  stock: {
    all: ["stock"],
    balances: (p) => ["stock", "balances", p],
    summary: ["stock", "summary"],
    ledger: (id, p) => ["stock", "ledger", id, p],
    alerts: ["stock", "alerts"],
  },
  sales: { all: ["sales"], list: (q) => [...], detail: (id) => [...] },
  customers: { all, list, detail },
  loans: { all, accounts: (p), transactions: (id, p) },
  analytics: { all, dashboard, production: (args), profitability: (r),
               stockHealth, bestSellers: (r) },
  activities: { all, list: (f), facets },
  users, roles, sessions, system: { all, ... },
};
```

Rule: `all` is the prefix every key in that group starts with, so
invalidating `qk.stock.all` reaches balances, ledger, summary and alerts.
Lists and details get a `"list"` / `"detail"` segment so a detail
invalidation never refetches every page of the list (today
`["products", id]` and `["products", params]` share a prefix shape).

## 4. Invalidation map

| Mutation | Invalidates |
|---|---|
| Record sale, void sale, restore sale | `sales.all`, `stock.all`, `notifications.all`, `materials.balances`/`ledger` (packaging), `customers.all`, `loans.all`, `analytics.all`, `activities.all` |
| Accept stock, stock count | `stock.all`, `notifications.all`, `materials.all` (wax), `analytics.all`, `activities.all` |
| Material delivery, material count | `materials.all`, `notifications.all`, `analytics.all`, `activities.all` |
| Loan repayment / advance | `loans.all`, `customers.all`, `analytics.dashboard`, `activities.all` |
| Product create / edit (incl. alert level, packet) | `products.all`, `materials.all` (its packet), `stock.all` (thresholds), `notifications.all`, `analytics.all` |
| Set price / cost | `products.detail(id)` + its prices/costs, `products.list`, `analytics.profitability`, `analytics.dashboard` |
| Material create / edit / deactivate (incl. alert level) | `materials.all`, `notifications.all`, `analytics.stockHealth`, `analytics.production` |
| Category CRUD | `categories.all`, `products.all` |
| Customer create / edit | `customers.all` |
| User / role / password / unlock | `users.all`, `roles.all`, `activities.all` |
| Session revoke | `sessions.all` |
| System settings, log purge | `system.all`, `activities.all` |

`InvalidateLedgerQueries` becomes a named group in the same file
(`LEDGER_GROUPS`), so the map above is the code, not a comment.
`activities.all` is added to every mutation (the API logs each one) — today
the log only refreshes on its own `staleTime`.

## 5. `select` and `enabled`

`select`:
- Record Sale / Accept Stock product pickers: `select` active products
  only (today each form filters `data` itself on every render).
- Material detail: `select: (page) => page.data[0]` on the single-material
  balances query.
- Stock balance lookup in Record Sale: `select` the one row.
- Bell: `select` the alert keys alongside the list so `UnreadCount` reuses
  a memoised array.

`enabled`:
- Detail queries: `enabled: Boolean(id)` (already).
- Analytics tabs: only the active tab's query (already, via the tab).
- Stock alerts: only when the user holds a stock or material permission
  (done in this PR).
- Packaging pre-check in Record Sale (optional follow-up): material
  balances only when the user holds `raw-material:read`, so a role
  without it never hits a 403 that would take the page down.

## 6. `networkMode` and `retry`, tied to the error rules

- `networkMode: "online"` (default) for queries: offline queries pause
  instead of failing, so no page error and no toast while the device is
  offline; they resume on reconnect.
- Mutations: `networkMode: "online"` too, so a sale tapped offline waits
  instead of erroring; the dialog shows "Waiting for connection…" from
  `isPaused`. Never `"always"` — a sale must not be sent twice.
- `retry`: unchanged (`ShouldRetryQuery`): never on 4xx (401 →
  sign-in, 403/404 → error page), twice on 5xx/network, with the default
  exponential `retryDelay`. Mutations keep `retry: 0` — a retried POST
  could record a sale twice; the server's reference-code retry already
  covers its own collision case.
- A query that fails after retries follows `QueryErrorSurface`: first
  load of main data → error page; otherwise → toast (and the bell).

## Rollout

1. `query-keys.ts` + move every hook to it (no behaviour change; tests
   for the invalidation groups).
2. Per-type defaults via `queryClient.setQueryDefaults(prefix, …)` in
   `QueryProvider` — one place, matching the table in §1.
3. `keepPreviousData` on the lists in §2.
4. Polling (alerts, stock summary, dashboard) and focus refetch on
   balances.
5. `select` cleanups.

Each step is a separate commit with a browser check of Sales, Stock and
the Dashboard.
