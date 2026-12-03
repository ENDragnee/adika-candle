import { prisma } from "@/lib/prisma";
import { LatestEffectiveDates } from "@/lib/received-date";

// When stock last came in per product: the latest received day of its
// ACCEPT entries (EffectiveDate). Products never accepted are absent.
export async function LoadLastReceivedByProduct(
  productIds: string[],
): Promise<Map<string, Date>> {
  if (productIds.length === 0) return new Map();
  const where = { productId: { in: productIds }, type: "ACCEPT" as const };
  const [dated, undated] = await Promise.all([
    prisma.stockLedgerEntry.groupBy({
      by: ["productId"],
      where: { ...where, receivedAt: { not: null } },
      _max: { receivedAt: true },
    }),
    prisma.stockLedgerEntry.groupBy({
      by: ["productId"],
      where: { ...where, receivedAt: null },
      _max: { createdAt: true },
    }),
  ]);
  return LatestEffectiveDates(
    dated.map((row) => ({ key: row.productId, at: row._max.receivedAt })),
    undated.map((row) => ({ key: row.productId, at: row._max.createdAt })),
  );
}
