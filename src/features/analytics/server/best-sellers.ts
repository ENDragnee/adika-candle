import type { Prisma } from "@/generated/prisma/client";
import { AddBusinessDays, StartOfBusinessDate } from "@/lib/business-time";
import { CartonsFromKg } from "@/lib/carton-decimal";
import { prisma } from "@/lib/prisma";
import { EffectiveDate } from "@/lib/received-date";
import { SoldBetweenWhere } from "@/lib/sold-date";
import { ZERO } from "./decimal";

export const DEFAULT_BEST_SELLERS_WINDOW_DAYS = 7;
const BEST_SELLERS_LIMIT = 10;

// Windows are midnight-aligned local calendar days, like every other
// report. Before Epic 21 this was a rolling `now − days` window, so its
// edges moved through the day.
// Epic 22: any from/to range; "prior" is the same number of days
// immediately before it.
export async function BuildBestSellers(range: { from: string; to: string }) {
  const currentStart = StartOfBusinessDate(range.from);
  const currentEnd = AddBusinessDays(StartOfBusinessDate(range.to), 1);
  const days = Math.round(
    (currentEnd.getTime() - currentStart.getTime()) / 86_400_000,
  );
  const priorStart = AddBusinessDays(currentStart, -days);

  const sales = await prisma.sale.findMany({
    where: {
      AND: [
        SoldBetweenWhere({ gte: priorStart, lt: currentEnd }),
        { voidedAt: null },
      ],
    },
    include: { product: { include: { category: true } } },
  });

  interface Bucket {
    productName: string;
    productSku: string;
    categoryName: string;
    unitsSoldCartons: Prisma.Decimal;
    revenue: Prisma.Decimal;
  }
  const current = new Map<string, Bucket>();
  const prior = new Map<string, Bucket>();

  for (const sale of sales) {
    const target = EffectiveDate(sale) >= currentStart ? current : prior;
    const bucket = target.get(sale.productId) ?? {
      productName: sale.product.name,
      productSku: sale.product.sku,
      categoryName: sale.product.category.name,
      unitsSoldCartons: ZERO,
      revenue: ZERO,
    };
    bucket.unitsSoldCartons = bucket.unitsSoldCartons.plus(
      CartonsFromKg(sale.quantityKg, sale.product.cartonSize),
    );
    bucket.revenue = bucket.revenue.plus(sale.totalAmount);
    target.set(sale.productId, bucket);
  }

  const rows = [...current.entries()].map(([productId, bucket]) => ({
    productId,
    bucket,
    priorBucket: prior.get(productId),
  }));

  const ToRow = ({
    productId,
    bucket,
    priorBucket,
  }: (typeof rows)[number]) => ({
    productId,
    productName: bucket.productName,
    productSku: bucket.productSku,
    categoryName: bucket.categoryName,
    unitsSoldCartons: bucket.unitsSoldCartons.toString(),
    revenue: bucket.revenue.toString(),
    priorUnitsSoldCartons: priorBucket?.unitsSoldCartons.toString() ?? "0",
    priorRevenue: priorBucket?.revenue.toString() ?? "0",
  });

  return {
    periodDays: days,
    byQuantity: [...rows]
      .sort((a, b) =>
        b.bucket.unitsSoldCartons.comparedTo(a.bucket.unitsSoldCartons),
      )
      .slice(0, BEST_SELLERS_LIMIT)
      .map(ToRow),
    byRevenue: [...rows]
      .sort((a, b) => b.bucket.revenue.comparedTo(a.bucket.revenue))
      .slice(0, BEST_SELLERS_LIMIT)
      .map(ToRow),
  };
}
