import { prisma } from "@/lib/prisma";
import { LatestEffectiveDates } from "@/lib/received-date";

// When a material last came in: the latest received day of its RECEIVED
// entries (EffectiveDate). Materials never received are absent.
export async function LoadLastReceivedByMaterial(
  materialIds: string[],
): Promise<Map<string, Date>> {
  if (materialIds.length === 0) return new Map();
  const where = { materialId: { in: materialIds }, type: "RECEIVED" as const };
  const [dated, undated] = await Promise.all([
    prisma.rawMaterialLedgerEntry.groupBy({
      by: ["materialId"],
      where: { ...where, receivedAt: { not: null } },
      _max: { receivedAt: true },
    }),
    prisma.rawMaterialLedgerEntry.groupBy({
      by: ["materialId"],
      where: { ...where, receivedAt: null },
      _max: { createdAt: true },
    }),
  ]);
  return LatestEffectiveDates(
    dated.map((row) => ({ key: row.materialId, at: row._max.receivedAt })),
    undated.map((row) => ({ key: row.materialId, at: row._max.createdAt })),
  );
}
