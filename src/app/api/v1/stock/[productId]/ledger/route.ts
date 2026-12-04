import {
  StockLedgerEntrySchema,
  ToStockLedgerEntryDTO,
  WITH_CARTON_SIZE_INCLUDE,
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

type Params = { productId: string };

export const GET = CreateApiRoute<PaginationQuery, Params>({
  moduleName: "stock.ledger",
  schema: PaginationQuerySchema,
  requiresAuth: { status: true, permission: "stock:read" },
  responseSchema: PaginatedResponseSchema(StockLedgerEntrySchema),
  handler: async (query, _session, params) => {
    const where = { productId: params?.productId };

    const [entries, total] = await Promise.all([
      prisma.stockLedgerEntry.findMany({
        where,
        // Ledger order is (createdAt, id): see LaterThan.
        orderBy: [{ createdAt: "desc" }, { id: "desc" }],
        include: WITH_CARTON_SIZE_INCLUDE,
        ...ToSkipTake(query),
      }),
      prisma.stockLedgerEntry.count({ where }),
    ]);
    const userNames = await LoadUserNames(
      entries.map((entry) => entry.createdById),
    );
    return {
      data: entries.map((entry) =>
        ToStockLedgerEntryDTO(entry, userNames.get(entry.createdById) ?? null),
      ),
      pagination: BuildPaginationMeta(query, total),
    };
  },
});
