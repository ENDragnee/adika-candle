import type { StockStatus } from "@/features/stock/stock-status";
import { prisma } from "@/lib/prisma";
import { SortMaterials } from "../material-order";
import { ClassifyMaterial } from "../material-status";
import type { RawMaterialKind } from "../material-units";

// Every active material's balance against its alert level — read by the
// Dashboard's attention list, Analytics → Stock Health and the
// notification center's stock alerts, so all three agree.
export interface MaterialHealthRow {
  materialId: string;
  materialName: string;
  kind: RawMaterialKind;
  // Both in the material's unit (kg, crt or pkt).
  quantity: string;
  threshold: string | null;
  status: StockStatus;
  // Last stock movement (ISO), or null if it never moved.
  updatedAt: string | null;
}

export async function LoadMaterialHealth(): Promise<MaterialHealthRow[]> {
  const materials = await prisma.rawMaterial.findMany({
    where: { isActive: true },
    include: { balance: true },
  });
  return SortMaterials(materials).map((material) => {
    const quantity = (material.balance?.quantityKg ?? 0).toString();
    const threshold = material.lowStockThreshold?.toString() ?? null;
    return {
      materialId: material.id,
      materialName: material.name,
      kind: material.kind,
      quantity,
      threshold,
      status: ClassifyMaterial(quantity, threshold),
      updatedAt: material.balance?.updatedAt.toISOString() ?? null,
    };
  });
}
