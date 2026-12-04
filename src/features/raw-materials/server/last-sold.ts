import { prisma } from "@/lib/prisma";
import { LatestEffectiveDates } from "@/lib/received-date";

// When packaging (crt, pkt) last went out with a sale: the latest sold
// day (EffectiveDate) of its SALE_USE entries whose sale is still live.
// General materials are never sold, so they are absent.
export async function LoadLastSoldByMaterial(
  materialIds: string[],
): Promise<Map<string, Date>> {
  if (materialIds.length === 0) return new Map();
  const where = {
    materialId: { in: materialIds },
    type: "SALE_USE" as const,
    sale: { voidedAt: null },
  };
  const [dated, undated] = await Promise.all([
    prisma.rawMaterialLedgerEntry.groupBy({
      by: ["materialId"],
      where: { ...where, soldAt: { not: null } },
      _max: { soldAt: true },
    }),
    prisma.rawMaterialLedgerEntry.groupBy({
      by: ["materialId"],
      where: { ...where, soldAt: null },
      _max: { createdAt: true },
    }),
  ]);
  return LatestEffectiveDates(
    dated.map((row) => ({ key: row.materialId, at: row._max.soldAt })),
    undated.map((row) => ({ key: row.materialId, at: row._max.createdAt })),
  );
}
