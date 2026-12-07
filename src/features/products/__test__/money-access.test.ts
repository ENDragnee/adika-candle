import { describe, expect, it } from "vitest";
import { ToSaleDTO } from "@/features/sales/validators/sale.schema";
import { Prisma } from "@/generated/prisma/client";
import { CanSeeCost, COST_PERMISSION } from "../cost-access";
import {
  CanSeePrice,
  MoneyAccessFor,
  PRICE_PERMISSION,
} from "../price-access";
import { ToProductDTO } from "../validators/product.schema";

const D = (value: number) => new Prisma.Decimal(value);
const NOW = new Date("2026-11-27T06:00:00Z");

// Default role permissions (prisma/seed.ts), trimmed to what matters here.
const INVENTORY_MANAGER = ["product:read", "sale:read", "sale:create"];
const MANAGER = [
  "product:read",
  "product:manage",
  PRICE_PERMISSION,
  COST_PERMISSION,
];
// A custom role that may see prices but not costs.
const PRICE_ONLY = ["product:read", PRICE_PERMISSION];

const product = {
  id: "p1",
  name: "Candle",
  sku: "SKU1",
  isActive: true,
  categoryId: "c1",
  category: {
    id: "c1",
    name: "Candles",
    description: null,
    isActive: true,
    createdAt: NOW,
    updatedAt: NOW,
  },
  cartonSize: "NORMAL" as const,
  lowStockThresholdKg: null,
  createdAt: NOW,
  updatedAt: NOW,
  // 100/kg price and 60/kg cost = 700 and 420 per 7 kg carton.
  prices: [{ amountPerKg: D(100) }],
  costs: [{ amountPerKg: D(60) }],
  packetMaterialId: null,
  packetMaterial: null,
  _count: { stockLedgerEntries: 0 },
} as unknown as Parameters<typeof ToProductDTO>[0];

const sale = {
  id: "s1",
  referenceCode: "S-1",
  productId: "p1",
  product,
  customerId: "cu1",
  customer: { name: "Merkato" },
  inputQuantity: D(1),
  inputUnitName: "carton",
  inputRatioToKg: D(7),
  quantityKg: D(7),
  unitPriceAtSale: D(100),
  totalAmount: D(700),
  costPerKgAtSale: D(60),
  paymentType: "CASH",
  createdById: "u1",
  createdAt: NOW,
  voidedAt: null,
  voidedById: null,
  voidReason: null,
} as unknown as Parameters<typeof ToSaleDTO>[0];

describe("CanSeeCost", () => {
  it("is false for the Inventory Manager's permissions", () => {
    expect(CanSeeCost(INVENTORY_MANAGER)).toBe(false);
  });

  it("is true with product:cost", () => {
    expect(CanSeeCost(MANAGER)).toBe(true);
  });

  it("is false with no session", () => {
    expect(CanSeeCost(undefined)).toBe(false);
  });
});

describe("CanSeePrice", () => {
  it("is false for the Inventory Manager's permissions", () => {
    expect(CanSeePrice(INVENTORY_MANAGER)).toBe(false);
  });

  it("is true with product:price", () => {
    expect(CanSeePrice(MANAGER)).toBe(true);
  });

  it("is false with no session", () => {
    expect(CanSeePrice(undefined)).toBe(false);
  });
});

describe("ToProductDTO money filtering", () => {
  it("leaves price and cost out for the Inventory Manager", () => {
    const dto = ToProductDTO(product, MoneyAccessFor(INVENTORY_MANAGER));
    expect(dto.currentPrice).toBeNull();
    expect(dto.currentCost).toBeNull();
    // Still says a price is set, so the product can be sold.
    expect(dto.hasPrice).toBe(true);
  });

  it("reports hasPrice false for a product with no price", () => {
    const dto = ToProductDTO(
      { ...product, prices: [] },
      MoneyAccessFor(INVENTORY_MANAGER),
    );
    expect(dto.hasPrice).toBe(false);
  });

  it("keeps price and leaves cost out with product:price only", () => {
    const dto = ToProductDTO(product, MoneyAccessFor(PRICE_ONLY));
    expect(dto.currentPrice).toBe("700");
    expect(dto.currentCost).toBeNull();
  });

  it("includes price and cost for the Manager", () => {
    const dto = ToProductDTO(product, MoneyAccessFor(MANAGER));
    expect(dto.currentPrice).toBe("700");
    expect(dto.currentCost).toBe("420");
    expect(dto.hasPrice).toBe(true);
  });
});

describe("ToSaleDTO money filtering", () => {
  it("leaves price, total and cost out for the Inventory Manager", () => {
    const dto = ToSaleDTO(sale, new Map(), MoneyAccessFor(INVENTORY_MANAGER));
    expect(dto.pricePerCarton).toBeNull();
    expect(dto.pricePerPacket).toBeNull();
    expect(dto.unitPriceAtSale).toBeNull();
    expect(dto.totalAmount).toBeNull();
    expect(dto.costPerKgAtSale).toBeNull();
    // Quantity stays.
    expect(dto.cartons).toBe("1");
  });

  it("keeps price and leaves the cost snapshot out with product:price only", () => {
    const dto = ToSaleDTO(sale, new Map(), MoneyAccessFor(PRICE_ONLY));
    expect(dto.costPerKgAtSale).toBeNull();
    expect(dto.pricePerCarton).toBe("700");
    expect(dto.totalAmount).toBe("700");
  });

  it("includes price, total and the cost snapshot for the Manager", () => {
    const dto = ToSaleDTO(sale, new Map(), MoneyAccessFor(MANAGER));
    expect(dto.pricePerCarton).toBe("700");
    expect(dto.totalAmount).toBe("700");
    expect(dto.costPerKgAtSale).toBe("60");
  });
});
