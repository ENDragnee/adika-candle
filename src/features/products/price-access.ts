import { CanSeeCost } from "./cost-access";

// Who may see what a product sells for: current prices, price history,
// and each sale's price and total (and the money totals built from
// them). The Inventory Manager doesn't hold this (2026-12-07): they
// accept stock in crt and record sales by quantity, and the API leaves
// prices out of their responses (`currentPrice`, `pricePerCarton`,
// `totalAmount`… come back null). Anyone with product:read still learns
// *whether* a product has a price (`hasPrice`), since an unpriced
// product can't be sold. See docs/DECISIONS.md. Client-safe — no server
// imports.
export const PRICE_PERMISSION = "product:price";

export function CanSeePrice(permissions: readonly string[] | undefined) {
  return permissions?.includes(PRICE_PERMISSION) ?? false;
}

// What money a product or sale DTO may carry for this caller. Required
// by ToProductDTO / ToSaleDTO, so no route can forget it.
export interface MoneyAccess {
  showPrice: boolean;
  showCost: boolean;
}

export function MoneyAccessFor(
  permissions: readonly string[] | undefined,
): MoneyAccess {
  return {
    showPrice: CanSeePrice(permissions),
    showCost: CanSeeCost(permissions),
  };
}
