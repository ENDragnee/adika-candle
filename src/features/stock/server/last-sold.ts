import { prisma } from "@/lib/prisma";
import { LatestEffectiveDates } from "@/lib/received-date";

// When each product was last sold: the latest sold day (EffectiveDate)
// of its live sales. Voided sales don't count. Products never sold are
// absent.
export async function LoadLastSoldByProduct(
  productIds: string[],
): Promise<Map<string, Date>> {
  if (productIds.length === 0) return new Map();
  const where = { productId: { in: productIds }, voidedAt: null };
  const [dated, undated] = await Promise.all([
    prisma.sale.groupBy({
      by: ["productId"],
      where: { ...where, soldAt: { not: null } },
      _max: { soldAt: true },
    }),
    prisma.sale.groupBy({
      by: ["productId"],
      where: { ...where, soldAt: null },
      _max: { createdAt: true },
    }),
  ]);
  return LatestEffectiveDates(
    dated.map((row) => ({ key: row.productId, at: row._max.soldAt })),
    undated.map((row) => ({ key: row.productId, at: row._max.createdAt })),
  );
}
