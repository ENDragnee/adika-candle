import { MoneyAccessFor } from "@/features/products/price-access";
import { RecordSale } from "@/features/sales/server/record-sale";
import { SaleTotalForLog } from "@/features/sales/server/sale-total";
import {
  CreateSaleInputSchema,
  SaleQuerySchema,
  SaleSchema,
  SalesSummarySchema,
  ToSaleDTO,
  WITH_SALE_RELATIONS_INCLUDE,
} from "@/features/sales/validators/sale.schema";
import { Prisma } from "@/generated/prisma/client";
import { CreateApiRoute } from "@/lib/api-handlers/rest.handler";
import { CartonsFromKg } from "@/lib/carton-decimal";
import { FormatSaleQuantity } from "@/lib/packing";
import {
  BuildPaginationMeta,
  PaginatedResponseSchema,
  PaginationQuerySchema,
  ToSkipTake,
} from "@/lib/pagination";
import { prisma } from "@/lib/prisma";
import { LoadUserNames } from "@/lib/server/user-names";
import { SoldOnDaysWhere, SoldSuffix } from "@/lib/sold-date";

const SalesQuerySchema = SaleQuerySchema.extend(PaginationQuerySchema.shape);

function BuildWhere(
  query: ReturnType<typeof SalesQuerySchema.parse>,
): Prisma.SaleWhereInput {
  // Filed by the day it was sold (soldAt ?? createdAt), so a sale
  // entered late shows under the day it happened.
  const soldOn = SoldOnDaysWhere(query.from, query.to);

  return {
    ...(query.createdById && { createdById: query.createdById }),
    ...(query.productId && { productId: query.productId }),
    ...(query.customerId && { customerId: query.customerId }),
    ...(query.paymentType && { paymentType: query.paymentType }),
    ...(query.search && {
      referenceCode: { contains: query.search, mode: "insensitive" as const },
    }),
    ...(soldOn && { AND: [soldOn] }),
    ...(query.status === "ACTIVE" && { voidedAt: null }),
    ...(query.status === "VOIDED" && { voidedAt: { not: null } }),
  };
}

export const GET = CreateApiRoute({
  moduleName: "sales",
  schema: SalesQuerySchema,
  requiresAuth: { status: true, permission: "sale:read" },
  responseSchema: PaginatedResponseSchema(SaleSchema).extend({
    summary: SalesSummarySchema,
  }),
  handler: async (query, session) => {
    const where = BuildWhere(query);
    // Totals always describe live sales — a voided sale never counts as
    // money taken, even when the list is showing voided rows.
    const summaryWhere: Prisma.SaleWhereInput = {
      AND: [where, { voidedAt: null }],
    };

    const [sales, total, totals, byPayment, byProduct] = await Promise.all([
      prisma.sale.findMany({
        where,
        include: WITH_SALE_RELATIONS_INCLUDE,
        orderBy: { createdAt: "desc" },
        ...ToSkipTake(query),
      }),
      prisma.sale.count({ where }),
      prisma.sale.aggregate({
        where: summaryWhere,
        _count: true,
        _sum: { totalAmount: true },
      }),
      prisma.sale.groupBy({
        by: ["paymentType"],
        where: summaryWhere,
        _sum: { totalAmount: true },
      }),
      // Cartons are per product (a Plus carton is heavier), so the kg total
      // is split by product before converting.
      prisma.sale.groupBy({
        by: ["productId"],
        where: summaryWhere,
        _sum: { quantityKg: true },
      }),
    ]);
    const sizes = await prisma.product.findMany({
      where: { id: { in: byProduct.map((row) => row.productId) } },
      select: { id: true, cartonSize: true },
    });
    const sizeOf = new Map(sizes.map((row) => [row.id, row.cartonSize]));
    const totalCartons = byProduct.reduce(
      (sum, row) =>
        sum.plus(
          CartonsFromKg(
            row._sum.quantityKg ?? new Prisma.Decimal(0),
            sizeOf.get(row.productId) ?? "NORMAL",
          ),
        ),
      new Prisma.Decimal(0),
    );
    const userNames = await LoadUserNames(
      sales.flatMap((sale) => [sale.createdById, sale.voidedById]),
    );
    const SumFor = (type: "CASH" | "LOAN") =>
      (
        byPayment.find((row) => row.paymentType === type)?._sum.totalAmount ??
        new Prisma.Decimal(0)
      ).toString();

    const access = MoneyAccessFor(session?.permissions);
    // Money totals only for callers who may see prices (product:price).
    const Money = (value: string) => (access.showPrice ? value : null);

    return {
      data: sales.map((sale) => ToSaleDTO(sale, userNames, access)),
      pagination: BuildPaginationMeta(query, total),
      summary: {
        saleCount: totals._count,
        totalCartons: totalCartons.toString(),
        totalAmount: Money((totals._sum.totalAmount ?? 0).toString()),
        cashAmount: Money(SumFor("CASH")),
        onAccountAmount: Money(SumFor("LOAN")),
      },
    };
  },
});

export const POST = CreateApiRoute({
  moduleName: "sales",
  schema: CreateSaleInputSchema,
  requiresAuth: { status: true, permission: "sale:create" },
  responseSchema: SaleSchema,
  activity: async ({ result }) => {
    const totalAmount = await SaleTotalForLog(result);
    return {
      type: "sales",
      action: "sale.create",
      message: `Sold ${FormatSaleQuantity(result, "BOTH")} of ${result.productName} for ETB ${totalAmount}${result.customerName ? ` to ${result.customerName}` : ""}${result.paymentType === "LOAN" ? " on account" : ""}${SoldSuffix(result.soldAt, result.createdAt)}`,
      entityType: "sale",
      entityId: result.id,
      entityLabel: result.referenceCode,
      changes: {
        product: result.productName,
        cartons: result.cartons,
        ...(result.inputUnitName === "PACKET" && {
          packets: result.inputQuantity,
        }),
        totalAmount,
        paymentType: result.paymentType,
        customer: result.customerName,
        ...(result.soldAt && { soldAt: result.soldAt }),
      },
    };
  },
  handler: async (body, session) => {
    // requiresAuth.status guarantees a session id here.
    const createdById = session?.id ?? "";
    const sale = await RecordSale(body, createdById);
    return ToSaleDTO(
      sale,
      await LoadUserNames([sale.createdById]),
      MoneyAccessFor(session?.permissions),
    );
  },
});
