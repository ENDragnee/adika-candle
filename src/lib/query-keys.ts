// Every React Query key in the app (docs/plans/react-query-caching.md).
// `all` is the prefix every key in its group starts with, so
// invalidating `qk.stock.all` reaches balances, ledgers and the summary.
// Lists and details get their own "list" / "detail" segment, so invalidating one product never refetches every page of the
// list. Params are typed loosely here (this file can't import feature
// types); each hook passes its own typed params.

type Params = object;

export const qk = {
  products: {
    all: ["products"] as const,
    list: (params: Params = {}) => ["products", "list", params] as const,
    detail: (id: string) => ["products", "detail", id] as const,
    prices: (id: string, params: Params = {}) =>
      ["products", "detail", id, "prices", params] as const,
    costs: (id: string, params: Params = {}) =>
      ["products", "detail", id, "costs", params] as const,
  },
  categories: {
    all: ["categories"] as const,
    list: (params: Params = {}) => ["categories", "list", params] as const,
  },
  materials: {
    all: ["raw-materials"] as const,
    list: (params: Params = {}) => ["raw-materials", "list", params] as const,
    detail: (id: string) => ["raw-materials", "detail", id] as const,
    balancesAll: ["raw-materials", "balances"] as const,
    balances: (params: Params = {}) =>
      ["raw-materials", "balances", params] as const,
    ledgerAll: ["raw-materials", "ledger"] as const,
    ledger: (id: string, params: Params = {}) =>
      ["raw-materials", "ledger", id, params] as const,
    receipts: (params: Params = {}) =>
      ["raw-materials", "receipts", params] as const,
  },
  stock: {
    all: ["stock"] as const,
    balancesAll: ["stock", "balances"] as const,
    balances: (params: Params = {}) => ["stock", "balances", params] as const,
    summary: ["stock", "summary"] as const,
    ledgerAll: ["stock", "ledger"] as const,
    ledger: (productId: string, params: Params = {}) =>
      ["stock", "ledger", productId, params] as const,
    receipts: (params: Params = {}) => ["stock", "receipts", params] as const,
  },
  sales: {
    all: ["sales"] as const,
    list: (params: Params = {}) => ["sales", "list", params] as const,
    detail: (id: string) => ["sales", "detail", id] as const,
  },
  customers: {
    all: ["customers"] as const,
    list: (params: Params = {}) => ["customers", "list", params] as const,
    detail: (id: string) => ["customers", "detail", id] as const,
  },
  loans: {
    all: ["loans"] as const,
    accountsAll: ["loans", "accounts"] as const,
    accounts: (params: Params = {}) => ["loans", "accounts", params] as const,
    transactionsAll: ["loans", "transactions"] as const,
    transactions: (accountId: string, params: Params = {}) =>
      ["loans", "transactions", accountId, params] as const,
  },
  analytics: {
    all: ["analytics"] as const,
    dashboard: ["analytics", "dashboard"] as const,
    production: (granularity: string, offset: number, range: Params = {}) =>
      ["analytics", "production", granularity, offset, range] as const,
    profitabilityAll: ["analytics", "profitability"] as const,
    profitability: (range: Params = {}) =>
      ["analytics", "profitability", range] as const,
    stockHealth: ["analytics", "stock-health"] as const,
    bestSellers: (range: Params = {}) =>
      ["analytics", "best-sellers", range] as const,
  },
  activities: {
    all: ["activities"] as const,
    list: (filters: Params = {}) => ["activities", "list", filters] as const,
    facets: ["activities", "facets"] as const,
  },
  users: {
    all: ["users"] as const,
    list: (params: Params = {}) => ["users", "list", params] as const,
  },
  roles: {
    all: ["roles"] as const,
  },
  sessions: {
    all: ["sessions"] as const,
    list: (params: Params = {}) => ["sessions", "list", params] as const,
    summary: ["sessions", "summary"] as const,
  },
  // The bell's inbox (stock alerts + recorded toasts).
  notifications: {
    all: ["notifications"] as const,
    inbox: ["notifications", "inbox"] as const,
  },
  system: {
    all: ["system"] as const,
    settings: ["system", "settings"] as const,
    logPurge: ["system", "log-purge"] as const,
  },
};

export type QueryKey = readonly unknown[];
