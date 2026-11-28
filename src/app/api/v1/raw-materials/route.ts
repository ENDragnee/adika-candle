import { NextResponse } from "next/server";
import { DEFAULT_MATERIAL_ALERT_LEVEL } from "@/features/raw-materials/material-units";
import {
  CreateRawMaterialInputSchema,
  MATERIAL_USED_BY_INCLUDE,
  RawMaterialListQuerySchema,
  RawMaterialSchema,
  ToRawMaterialDTO,
} from "@/features/raw-materials/validators/raw-material.schema";
import { Prisma } from "@/generated/prisma/client";
import { CreateApiRoute } from "@/lib/api-handlers/rest.handler";
import {
  BuildPaginationMeta,
  PaginatedResponseSchema,
  PaginationQuerySchema,
  ToSkipTake,
} from "@/lib/pagination";
import { prisma } from "@/lib/prisma";

export const GET = CreateApiRoute({
  moduleName: "raw-materials",
  schema: RawMaterialListQuerySchema.extend(PaginationQuerySchema.shape),
  // Inventory Manager needs to read the catalog too, to populate the
  // material picker on "Record activity" — read-only for them, full CRUD
  // for Manager. Mirrors the loans-transactions route's multi-permission
  // gate.
  requiresAuth: {
    status: true,
    permission: ["raw-material:read", "raw-material:manage"],
  },
  responseSchema: PaginatedResponseSchema(RawMaterialSchema),
  handler: async (query) => {
    const where = query.kind === "ALL" ? {} : { kind: query.kind };
    const [materials, total] = await Promise.all([
      prisma.rawMaterial.findMany({
        where,
        orderBy: { name: "asc" },
        include: MATERIAL_USED_BY_INCLUDE,
        ...ToSkipTake(query),
      }),
      prisma.rawMaterial.count({ where }),
    ]);
    return {
      data: materials.map(ToRawMaterialDTO),
      pagination: BuildPaginationMeta(query, total),
    };
  },
});

export const POST = CreateApiRoute({
  moduleName: "raw-materials",
  schema: CreateRawMaterialInputSchema,
  requiresAuth: { status: true, permission: "raw-material:manage" },
  responseSchema: RawMaterialSchema,
  activity: ({ result }) => ({
    type: "materials",
    action: "material.create",
    message: `Added raw material ${result.name}`,
    entityType: "material",
    entityId: result.id,
    entityLabel: result.name,
  }),
  handler: async (body) => {
    try {
      const material = await prisma.rawMaterial.create({
        data: {
          ...body,
          lowStockThreshold:
            body.lowStockThreshold === undefined
              ? DEFAULT_MATERIAL_ALERT_LEVEL.GENERAL
              : body.lowStockThreshold,
        },
        include: MATERIAL_USED_BY_INCLUDE,
      });
      return ToRawMaterialDTO(material);
    } catch (err) {
      if (
        err instanceof Prisma.PrismaClientKnownRequestError &&
        err.code === "P2002"
      ) {
        return NextResponse.json(
          { error: "A raw material with that name already exists" },
          { status: 409 },
        );
      }
      throw err;
    }
  },
});
