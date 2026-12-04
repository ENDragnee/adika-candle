import { SortMaterials } from "@/features/raw-materials/material-order";
import { LoadLastReceivedByMaterial } from "@/features/raw-materials/server/last-received";
import { LoadLastSoldByMaterial } from "@/features/raw-materials/server/last-sold";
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
      const page = all.slice(skip, skip + take);
      return {
        data: await WithLastReceived(page),
        pagination: BuildPaginationMeta(query, all.length),
      };
    }

    const [materials, total] = await Promise.all([
      prisma.rawMaterial.findMany({ where, include, orderBy, skip, take }),
      prisma.rawMaterial.count({ where }),
    ]);
    return {
      data: await WithLastReceived(materials),
      pagination: BuildPaginationMeta(query, total),
    };
  },
});

async function WithLastReceived(
  materials: Parameters<typeof ToRawMaterialBalanceDTO>[0][],
) {
  const materialIds = materials.map((material) => material.id);
  const [lastReceived, lastSold] = await Promise.all([
    LoadLastReceivedByMaterial(materialIds),
    LoadLastSoldByMaterial(materialIds),
  ]);
  return materials.map((material) =>
    ToRawMaterialBalanceDTO(
      material,
      lastReceived.get(material.id) ?? null,
      lastSold.get(material.id) ?? null,
    ),
  );
}
