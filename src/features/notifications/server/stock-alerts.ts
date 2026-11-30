import { CompareProductNames } from "@/features/products/product-order";
import { CompareMaterials } from "@/features/raw-materials/material-order";
import type { MaterialHealthRow } from "@/features/raw-materials/server/material-health";
import { LoadMaterialHealth } from "@/features/raw-materials/server/material-health";
import {
  ClassifyStock,
  NeedsStockAttention,
  STOCK_STATUSES,
} from "@/features/stock/stock-status";
import { KgToCartons } from "@/lib/packing";
import { prisma } from "@/lib/prisma";
import { CompareLatestFirst } from "../notification-order";
import type { StockAlertDTO } from "../validators/stock-alert.schema";

export interface ProductStockRow {
  productId: string;
  productName: string;
  quantityCartons: number;
  thresholdCartons: number | null;
  // Last stock movement (ISO), or null if it never moved.
  updatedAt: string | null;
}

const URGENCY = new Map(STOCK_STATUSES.map((status, index) => [status, index]));

// Within one urgency: products in the product order, then materials in
// the material order (docs/DECISIONS.md, "Default product order").
function TieBreak(a: StockAlertDTO, b: StockAlertDTO): number {
  if (a.subject !== b.subject) return a.subject === "PRODUCT" ? -1 : 1;
  if (a.materialKind && b.materialKind) {
    return CompareMaterials(
      { name: a.name, kind: a.materialKind },
      { name: b.name, kind: b.materialKind },
    );
  }
  return CompareProductNames(a.name, b.name);
}

// The bell's stock alerts: every product and material whose status puts
// it on the Dashboard's attention list (NeedsStockAttention), latest first
// (by last stock movement), then most urgent. Pure, so the rule is tested without a database.
export function BuildStockAlerts(
  products: ProductStockRow[],
  materials: MaterialHealthRow[],
): StockAlertDTO[] {
  const alerts: StockAlertDTO[] = [];
  for (const product of products) {
    const status = ClassifyStock(
      product.quantityCartons,
      product.thresholdCartons,
    );
    if (!NeedsStockAttention(status)) continue;
    alerts.push({
      id: `product-${product.productId}`,
      subject: "PRODUCT",
      subjectId: product.productId,
      name: product.productName,
      status,
      materialKind: null,
      quantity: String(product.quantityCartons),
      threshold:
        product.thresholdCartons === null
          ? null
          : String(product.thresholdCartons),
      at: product.updatedAt,
    });
  }
  for (const material of materials) {
    if (!NeedsStockAttention(material.status)) continue;
    alerts.push({
      id: `material-${material.materialId}`,
      subject: "MATERIAL",
      subjectId: material.materialId,
      name: material.materialName,
      status: material.status,
      materialKind: material.kind,
      quantity: material.quantity,
      threshold: material.threshold,
      at: material.updatedAt,
    });
  }
  return alerts.sort(
    (a, b) =>
      CompareLatestFirst(a.at, b.at) ||
      (URGENCY.get(a.status) ?? 0) - (URGENCY.get(b.status) ?? 0) ||
      TieBreak(a, b),
  );
}

async function LoadProductStock(): Promise<ProductStockRow[]> {
  const products = await prisma.product.findMany({
    where: { isActive: true },
    include: { stockBalance: true },
  });
  return products.map((product) => ({
    productId: product.id,
    productName: product.name,
    quantityCartons: KgToCartons(
      Number(product.stockBalance?.quantityKg ?? 0),
      product.cartonSize,
    ),
    thresholdCartons:
      product.lowStockThresholdKg === null
        ? null
        : KgToCartons(Number(product.lowStockThresholdKg), product.cartonSize),
    updatedAt: product.stockBalance?.updatedAt.toISOString() ?? null,
  }));
}

// Only what the viewer may read: products with stock:read, materials
// with raw-material:read or raw-material:manage.
export async function LoadStockAlerts(permissions: string[]) {
  const canSeeStock = permissions.includes("stock:read");
  const canSeeMaterials =
    permissions.includes("raw-material:read") ||
    permissions.includes("raw-material:manage");
  const [products, materials] = await Promise.all([
    canSeeStock ? LoadProductStock() : Promise.resolve([]),
    canSeeMaterials ? LoadMaterialHealth() : Promise.resolve([]),
  ]);
  return BuildStockAlerts(products, materials);
}
