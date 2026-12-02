import {
  MaterialReceiptSchema,
  ToRawMaterialLedgerEntryDTO,
} from "@/features/raw-materials/validators/raw-material.schema";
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

// Deliveries across every material, newest entered first — where the
// Inventory Manager (who has no per-material history page) checks and
// corrects received dates.
export const GET = CreateApiRoute<PaginationQuery>({
  moduleName: "raw-materials.receipts",
  schema: PaginationQuerySchema,
  requiresAuth: {
    status: true,
    permission: ["raw-material:read", "raw-material:manage"],
  },
  responseSchema: PaginatedResponseSchema(MaterialReceiptSchema),
  handler: async (query) => {
    const where = { type: "RECEIVED" as const };

    const [entries, total] = await Promise.all([
      prisma.rawMaterialLedgerEntry.findMany({
        where,
        orderBy: { createdAt: "desc" },
        include: { material: { select: { name: true, kind: true } } },
        ...ToSkipTake(query),
      }),
      prisma.rawMaterialLedgerEntry.count({ where }),
    ]);
    const userNames = await LoadUserNames(
      entries.map((entry) => entry.createdById),
    );
    return {
      data: entries.map((entry) => ({
        ...ToRawMaterialLedgerEntryDTO(
          entry,
          userNames.get(entry.createdById) ?? null,
        ),
        materialName: entry.material.name,
        kind: entry.material.kind,
      })),
      pagination: BuildPaginationMeta(query, total),
    };
  },
});
