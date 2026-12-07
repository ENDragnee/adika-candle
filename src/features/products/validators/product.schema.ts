import { z } from "zod";
import {
  CategorySchema,
  ToCategoryDTO,
} from "@/features/categories/validators/category.schema";
import type {
  Category,
  Cost,
  Price,
  Product,
  RawMaterial,
} from "@/generated/prisma/client";
import { CartonsString, PerCarton } from "@/lib/carton-decimal";
import { ListQuerySchema } from "@/lib/list-query";
import { CARTON_SIZES } from "@/lib/packing";
import type { MoneyAccess } from "../price-access";

export const CartonSizeSchema = z.enum(CARTON_SIZES);

const PackagingMaterialSchema = z.object({
  id: z.string(),
  name: z.string(),
  isActive: z.boolean(),
});

export const ProductSchema = z.object({
  id: z.string(),
  name: z.string(),
  sku: z.string(),
  isActive: z.boolean(),
  categoryId: z.string(),
  category: CategorySchema,
  // Normal (7 kg) or Plus (8.5 kg) — see src/lib/packing.ts.
  cartonSize: CartonSizeSchema,
  // Active price/cost per carton (stored per kg, converted here). Null =
  // not set. `currentPrice` is also null when the caller lacks
  // product:price (../price-access.ts), `currentCost` when they lack
  // product:cost (../cost-access.ts).
  currentPrice: z.string().nullable(),
  currentCost: z.string().nullable(),
  // Whether an active price is set, sent to everyone: a product with no
  // price can't be sold, even by someone who can't see the price.
  hasPrice: z.boolean(),
  // Low-stock alert level in cartons. Null means no alert is ever raised
  // for this product. New products start at 2 crt — see docs/DECISIONS.md
  // (2026-11-28, "Low-stock alerts on every product and material").
  lowStockThresholdCartons: z.string().nullable(),
  // True once stock has ever moved — the carton size is then fixed.
  hasStockHistory: z.boolean(),
  // The packet material it is sold in. Null only for a product made
  // before packaging was tracked and not yet given one.
  packetMaterial: PackagingMaterialSchema.nullable(),
  // The carton material it ships in. Null only for a product made before
  // each product had its own carton and not yet given one.
  cartonMaterial: PackagingMaterialSchema.nullable(),
  createdAt: z.iso.datetime(),
  updatedAt: z.iso.datetime(),
});

export type ProductDTO = z.infer<typeof ProductSchema>;

export const ProductListResponseSchema = z.array(ProductSchema);

// Which carton or packet a product uses: a new one of its own (the
// default — named "<product> crt" / "<product> pkt" unless a name is
// typed) or one another product already uses.
export const PackagingChoiceSchema = z.discriminatedUnion("mode", [
  z.object({
    mode: z.literal("NEW"),
    name: z.string().trim().max(120).optional(),
  }),
  z.object({
    mode: z.literal("EXISTING"),
    materialId: z.string().min(1, "Pick one"),
  }),
]);

export type PackagingChoice = z.infer<typeof PackagingChoiceSchema>;

export const CreateProductInputSchema = z.object({
  name: z.string().trim().min(1, "Name is required").max(160),
  categoryId: z.string().min(1, "Category is required"),
  cartonSize: CartonSizeSchema.default("NORMAL"),
  carton: PackagingChoiceSchema.default({ mode: "NEW" }),
  packet: PackagingChoiceSchema.default({ mode: "NEW" }),
});

export type CreateProductInput = z.input<typeof CreateProductInputSchema>;

export const UpdateProductInputSchema = z.object({
  name: z.string().trim().min(1, "Name is required").max(160).optional(),
  categoryId: z.string().min(1, "Category is required").optional(),
  isActive: z.boolean().optional(),
  // Rejected once the product has stock history.
  cartonSize: CartonSizeSchema.optional(),
  // Explicit null clears the threshold (no alert); a number sets it;
  // omitted leaves it unchanged.
  lowStockThresholdCartons: z
    .union([z.coerce.number().positive().finite(), z.null()])
    .optional(),
  // Moves the product to another carton / packet. Past sales keep the
  // packaging they used (their SALE_USE rows point at it).
  carton: PackagingChoiceSchema.optional(),
  packet: PackagingChoiceSchema.optional(),
});

export type UpdateProductInput = z.infer<typeof UpdateProductInputSchema>;

type ProductWithRelations = Product & {
  category: Category;
  prices: Pick<Price, "amountPerKg">[];
  costs: Pick<Cost, "amountPerKg">[];
  packetMaterial: Pick<RawMaterial, "id" | "name" | "isActive"> | null;
  cartonMaterial: Pick<RawMaterial, "id" | "name" | "isActive"> | null;
  _count: { stockLedgerEntries: number };
};

// `access` is MoneyAccessFor(session permissions). Required, so no route
// can forget it and leak price or cost to the Inventory Manager.
export function ToProductDTO(
  product: ProductWithRelations,
  access: MoneyAccess,
): ProductDTO {
  const size = product.cartonSize;
  const activePrice = product.prices[0]?.amountPerKg;
  const price = access.showPrice ? activePrice : undefined;
  const cost = access.showCost ? product.costs[0]?.amountPerKg : undefined;
  return {
    id: product.id,
    name: product.name,
    sku: product.sku,
    isActive: product.isActive,
    categoryId: product.categoryId,
    category: ToCategoryDTO(product.category),
    cartonSize: size,
    currentPrice: price ? PerCarton(price, size) : null,
    currentCost: cost ? PerCarton(cost, size) : null,
    hasPrice: activePrice !== undefined,
    lowStockThresholdCartons: product.lowStockThresholdKg
      ? CartonsString(product.lowStockThresholdKg, size)
      : null,
    hasStockHistory: product._count.stockLedgerEntries > 0,
    packetMaterial: product.packetMaterial,
    cartonMaterial: product.cartonMaterial,
    createdAt: product.createdAt.toISOString(),
    updatedAt: product.updatedAt.toISOString(),
  };
}

// The active-price/cost include shared by every query that needs
// `currentPrice`/`currentCost` — keep this in sync with ToProductDTO.
export const ACTIVE_PRICE_INCLUDE = {
  category: true,
  prices: {
    where: { effectiveTo: null },
    take: 1,
    select: { amountPerKg: true },
  },
  costs: {
    where: { effectiveTo: null },
    take: 1,
    select: { amountPerKg: true },
  },
  packetMaterial: { select: { id: true, name: true, isActive: true } },
  cartonMaterial: { select: { id: true, name: true, isActive: true } },
  _count: { select: { stockLedgerEntries: true } },
} as const;

export const PRODUCT_SORT_KEYS = [
  "default",
  "name",
  "sku",
  "createdAt",
] as const;

// Searches name and SKU.
export const ProductQuerySchema = ListQuerySchema(PRODUCT_SORT_KEYS, "default");
export type ProductQuery = z.input<typeof ProductQuerySchema>;
