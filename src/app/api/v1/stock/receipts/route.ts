import {
  StockReceiptSchema,
  ToStockLedgerEntryDTO,
} from "@/features/stock/validators/stock.schema";
import { CreateApiRoute } from "@/lib/api-handlers/rest.handler";
import {
  BuildPaginationMeta,
  PaginatedResponseSchema,
  type PaginationQuery,
  PaginationQuerySchema,
  ToSkipTake,
} from "@/lib/pagination";
import { prisma } from "@/lib/prisma";
import { LoadUserNames } from "@/lib/server/user-names";

// Stock accepted across every product, newest entered first — where the
// Inventory Manager (who has no per-product history page) checks and
// corrects received dates.
export const GET = CreateApiRoute<PaginationQuery>({
  moduleName: "stock.receipts",
  schema: PaginationQuerySchema,
  requiresAuth: { status: true, permission: "stock:read" },
  responseSchema: PaginatedResponseSchema(StockReceiptSchema),
  handler: async (query) => {
    const where = { type: "ACCEPT" as const };

    const [entries, total] = await Promise.all([
      prisma.stockLedgerEntry.findMany({
        where,
        orderBy: { createdAt: "desc" },
        include: { product: { select: { name: true, cartonSize: true } } },
        ...ToSkipTake(query),
      }),
      prisma.stockLedgerEntry.count({ where }),
    ]);
    const userNames = await LoadUserNames(
      entries.map((entry) => entry.createdById),
    );
    return {
      data: entries.map((entry) => ({
        ...ToStockLedgerEntryDTO(
          entry,
          userNames.get(entry.createdById) ?? null,
        ),
        productName: entry.product.name,
      })),
      pagination: BuildPaginationMeta(query, total),
    };
  },
});
