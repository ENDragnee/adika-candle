import { SortMaterials } from "@/features/raw-materials/material-order";
import {
  MATERIAL_USED_BY_INCLUDE,
  RawMaterialBalanceQuerySchema,
  RawMaterialBalanceSchema,
  ToRawMaterialBalanceDTO,
} from "@/features/raw-materials/validators/raw-material.schema";
import type { Prisma } from "@/generated/prisma/client";
import { CreateApiRoute } from "@/lib/api-handlers/rest.handler";
import { DEFAULT_SORT } from "@/lib/list-query";
import {
  BuildPaginationMeta,
  PaginatedResponseSchema,
  PaginationQuerySchema,
  ToSkipTake,
} from "@/lib/pagination";
import { prisma } from "@/lib/prisma";

const BalancesQuerySchema = RawMaterialBalanceQuerySchema.extend(
  PaginationQuerySchema.shape,
);

export const GET = CreateApiRoute({
  moduleName: "raw-materials.balances",
  schema: BalancesQuerySchema,
  requiresAuth: {
    status: true,
    permission: ["raw-material:read", "raw-material:manage"],
  },
  responseSchema: PaginatedResponseSchema(RawMaterialBalanceSchema),
  handler: async (query) => {
    const where: Prisma.RawMaterialWhereInput = {
      ...(query.materialId && { id: query.materialId }),
      ...(query.kind && { kind: query.kind }),
      ...(query.search && {
        name: { contains: query.search, mode: "insensitive" },
      }),
    };
    const orderBy: Prisma.RawMaterialOrderByWithRelationInput[] =
      query.sort === "quantity"
        ? [{ balance: { quantityKg: query.dir } }, { name: "asc" }]
        : [{ name: query.dir }];

    const include = { balance: true, ...MATERIAL_USED_BY_INCLUDE };
    const { skip, take } = ToSkipTake(query);

    // Default sort: the material order (material-order.ts). Prisma can't
    // express it; materials are a few dozen rows, so sort all and slice.
    if (query.sort === DEFAULT_SORT) {
      const all = SortMaterials(
        await prisma.rawMaterial.findMany({ where, include }),
      );
      return {
        data: all.slice(skip, skip + take).map(ToRawMaterialBalanceDTO),
        pagination: BuildPaginationMeta(query, all.length),
      };
    }

    const [materials, total] = await Promise.all([
      prisma.rawMaterial.findMany({ where, include, orderBy, skip, take }),
      prisma.rawMaterial.count({ where }),
    ]);
    return {
      data: materials.map(ToRawMaterialBalanceDTO),
      pagination: BuildPaginationMeta(query, total),
    };
  },
});
