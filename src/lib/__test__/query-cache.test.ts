import { QueryClient } from "@tanstack/react-query";
import { describe, expect, it } from "vitest";
import { ApplyQueryDefaults } from "../query-defaults";
import { INVALIDATION_GROUPS } from "../query-invalidation";
import { type QueryKey, qk } from "../query-keys";

// React Query's prefix rule: `prefix` reaches `key` when it is a leading
// slice of it (objects compared by value).
function Reaches(prefix: QueryKey, key: QueryKey): boolean {
  return prefix.every(
    (part, index) => JSON.stringify(part) === JSON.stringify(key[index]),
  );
}

function Invalidated(group: keyof typeof INVALIDATION_GROUPS, key: QueryKey) {
  return INVALIDATION_GROUPS[group].some((prefix) => Reaches(prefix, key));
}

describe("query keys", () => {
  it("keeps a detail out of its list's prefix and vice versa", () => {
    expect(Reaches(qk.products.detail("p1"), qk.products.list({}))).toBe(false);
    expect(Reaches(qk.products.list({}), qk.products.detail("p1"))).toBe(false);
  });

  it("puts every key of a group under its `all` prefix", () => {
    expect(Reaches(qk.stock.all, qk.stock.summary)).toBe(true);
    expect(Reaches(qk.notifications.all, qk.notifications.inbox)).toBe(true);
    expect(Reaches(qk.products.all, qk.products.prices("p1"))).toBe(true);
    expect(Reaches(qk.materials.all, qk.materials.ledger("m1"))).toBe(true);
  });
});

describe("invalidation map", () => {
  it("refreshes stock, packaging, balances, reports and the bell after a sale", () => {
    for (const key of [
      qk.sales.list({}),
      qk.stock.balances({}),
      qk.notifications.inbox,
      qk.materials.balances({}),
      qk.materials.ledger("m1"),
      qk.customers.detail("c1"),
      qk.loans.accounts({}),
      qk.analytics.dashboard,
    ]) {
      expect(Invalidated("sale", key)).toBe(true);
    }
    expect(Invalidated("sale", qk.products.list({}))).toBe(false);
  });

  it("refreshes the wax balance after production", () => {
    expect(Invalidated("production", qk.notifications.inbox)).toBe(true);
    expect(Invalidated("production", qk.materials.balances({}))).toBe(true);
    expect(Invalidated("production", qk.stock.ledger("p1"))).toBe(true);
  });

  it("refreshes the bell and Stock Health when a material changes", () => {
    expect(Invalidated("material", qk.notifications.inbox)).toBe(true);
    expect(Invalidated("material", qk.analytics.stockHealth)).toBe(true);
    expect(Invalidated("material", qk.stock.balances({}))).toBe(false);
  });

  it("refreshes the bell when a product's alert level changes", () => {
    expect(Invalidated("product", qk.notifications.inbox)).toBe(true);
  });

  it("refreshes margins on a new price or cost", () => {
    expect(Invalidated("pricing", qk.products.costs("p1"))).toBe(true);
    expect(Invalidated("pricing", qk.analytics.profitability({}))).toBe(true);
  });

  it("refreshes the activity log after every kind of mutation", () => {
    for (const group of Object.keys(INVALIDATION_GROUPS)) {
      expect(
        Invalidated(
          group as keyof typeof INVALIDATION_GROUPS,
          qk.activities.list({}),
        ),
      ).toBe(true);
    }
  });
});

describe("freshness defaults", () => {
  const client = new QueryClient();
  ApplyQueryDefaults(client);
  const Defaults = (key: QueryKey) => client.getQueryDefaults([...key]);

  it("caches the catalog for 5 minutes, without focus refetch", () => {
    expect(Defaults(qk.products.list({}))).toMatchObject({
      staleTime: 5 * 60_000,
      gcTime: 30 * 60_000,
      refetchOnWindowFocus: false,
    });
    expect(Defaults(qk.materials.detail("m1")).staleTime).toBe(5 * 60_000);
  });

  it("keeps balances fresh: 15 s and refetch on focus", () => {
    for (const key of [
      qk.stock.balances({}),
      qk.materials.balances({}),
      qk.customers.list({}),
    ]) {
      expect(Defaults(key)).toMatchObject({
        staleTime: 15_000,
        refetchOnWindowFocus: true,
      });
    }
  });

  it("lets a narrower prefix override a broader one", () => {
    expect(Defaults(qk.materials.ledger("m1")).staleTime).toBe(30_000);
    expect(Defaults(qk.stock.ledger("p1")).staleTime).toBe(30_000);
    expect(Defaults(qk.loans.transactions("a1")).staleTime).toBe(30_000);
  });

  it("polls the bell and the stock summary every minute", () => {
    expect(Defaults(qk.notifications.inbox)).toMatchObject({
      staleTime: 15_000,
      refetchInterval: 60_000,
    });
    expect(Defaults(qk.stock.summary).refetchInterval).toBe(60_000);
    expect(Defaults(qk.stock.balances({})).refetchInterval).toBeUndefined();
  });

  it("caches analytics for 2 minutes and polls only the dashboard", () => {
    expect(Defaults(qk.analytics.stockHealth)).toMatchObject({
      staleTime: 2 * 60_000,
      refetchOnWindowFocus: false,
    });
    expect(Defaults(qk.analytics.dashboard).refetchInterval).toBe(5 * 60_000);
    expect(Defaults(qk.analytics.stockHealth).refetchInterval).toBeUndefined();
  });
});
