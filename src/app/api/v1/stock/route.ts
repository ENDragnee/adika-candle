import { DEFAULT_PRODUCT_SORT } from "@/features/products/product-order";
import {
  FindProductPageInDefaultOrder,
  type ProductPageQuery,
} from "@/features/products/server/default-order";
import { LoadLastReceivedByProduct } from "@/features/stock/server/last-received";
import { LoadLastSoldByProduct } from "@/features/stock/server/last-sold";
import {
  StockBalanceQuerySchema,
  StockBalanceSchema,
  ToStockBalanceDTO,
} from "@/features/stock/validators/stock.schema";
import type { Prisma } from "@/generated/prisma/client";
import { CreateApiRoute } from "@/lib/api-handlers/rest.handler";
import {
  BuildPaginationMeta,
  PaginatedResponseSchema,
  PaginationQuerySchema,
  ToSkipTake,
} from "@/lib/pagination";
import { prisma } from "@/lib/prisma";

const StockQuerySchema = StockBalanceQuerySchema.extend(
  PaginationQuerySchema.shape,
);

export const GET = CreateApiRoute({
  moduleName: "stock",
  schema: StockQuerySchema,
  requiresAuth: { status: true, permission: "stock:read" },
  responseSchema: PaginatedResponseSchema(StockBalanceSchema),
  handler: async (query) => {
    const where: Prisma.ProductWhereInput = {
      ...(query.productId && { id: query.productId }),
      ...(query.search && {
        OR: [
          { name: { contains: query.search, mode: "insensitive" } },
          { sku: { contains: query.search, mode: "insensitive" } },
        ],
      }),
    };
    const { skip, take } = ToSkipTake(query);
    const FindPage = (page: ProductPageQuery) =>
      prisma.product.findMany({ ...page, include: { stockBalance: true } });
    const orderBy: Prisma.ProductOrderByWithRelationInput[] =
      query.sort === "quantity"
        ? [{ stockBalance: { quantityKg: query.dir } }, { name: "asc" }]
        : [{ name: query.dir }];

    // Default sort: the owner's product order (product-order.ts).
    const [products, total] = await Promise.all([
      query.sort === DEFAULT_PRODUCT_SORT
        ? FindProductPageInDefaultOrder(where, { skip, take }, FindPage)
        : FindPage({ where, orderBy, skip, take }),
      prisma.product.count({ where }),
    ]);
    const productIds = products.map((product) => product.id);
    const [lastReceived, lastSold] = await Promise.all([
      LoadLastReceivedByProduct(productIds),
      LoadLastSoldByProduct(productIds),
    ]);
    return {
      data: products.map((product) =>
        ToStockBalanceDTO(
          product,
          lastReceived.get(product.id) ?? null,
          lastSold.get(product.id) ?? null,
        ),
      ),
      pagination: BuildPaginationMeta(query, total),
    };
  },
});
