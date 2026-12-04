"use client";

import { StockBalanceList } from "./stock-balance-list";

// The Inventory Manager's home: what's left, in cartons. No money and no
// metrics (no totals or "today" tiles) — those are Manager-only
// (analytics:read). Prices show only where a sale is recorded.
export function InventoryDashboard() {
  return (
    <div className="flex flex-col gap-2">
      <h2 className="text-sm font-semibold">Remaining stock</h2>
      <StockBalanceList />
    </div>
  );
}
