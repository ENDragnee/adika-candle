import { NextResponse } from "next/server";
import { SortByProductOrder } from "@/features/products/product-order";
import type {
  RawMaterialDTO,
  UpdateRawMaterialInput,
} from "@/features/raw-materials/validators/raw-material.schema";
import {
  MATERIAL_USED_BY_INCLUDE,
  RawMaterialSchema,
  ToRawMaterialDTO,
  UpdateRawMaterialInputSchema,
} from "@/features/raw-materials/validators/raw-material.schema";
import { Prisma } from "@/generated/prisma/client";
import { CreateApiRoute } from "@/lib/api-handlers/rest.handler";
import { prisma } from "@/lib/prisma";

type Params = { id: string };

export const GET = CreateApiRoute<unknown, Params, RawMaterialDTO>({
  moduleName: "raw-materials",
  requiresAuth: {
    status: true,
    permission: ["raw-material:read", "raw-material:manage"],
  },
  responseSchema: RawMaterialSchema,
  handler: async (_body, _session, params) => {
    const material = await prisma.rawMaterial.findUnique({
      where: { id: params?.id },
      include: MATERIAL_USED_BY_INCLUDE,
    });

    if (!material) {
      return NextResponse.json(
        { error: "Raw material not found" },
        { status: 404 },
      );
    }

    return ToRawMaterialDTO(material);
  },
});

export const PATCH = CreateApiRoute<
  UpdateRawMaterialInput,
  Params,
  RawMaterialDTO
>({
  moduleName: "raw-materials",
  schema: UpdateRawMaterialInputSchema,
  requiresAuth: { status: true, permission: "raw-material:manage" },
  responseSchema: RawMaterialSchema,
  activity: ({ body, result }) => ({
    type: "materials",
    action:
      body.isActive === false
        ? "material.deactivate"
        : body.isActive === true
          ? "material.activate"
          : "material.update",
    message:
      body.isActive === false
        ? `Deactivated raw material ${result.name}`
        : body.isActive === true
          ? `Reactivated raw material ${result.name}`
          : `Edited raw material ${result.name}`,
    entityType: "material",
    entityId: result.id,
    entityLabel: result.name,
    changes: { ...body },
  }),
  handler: async (body, _session, params) => {
    // Packaging is counted in whole cartons and packets, so its alert
    // level is too.
    if (
      typeof body.lowStockThreshold === "number" &&
      !Number.isInteger(body.lowStockThreshold)
    ) {
      const existing = await prisma.rawMaterial.findUnique({
        where: { id: params?.id },
        select: { kind: true },
      });
      if (existing && existing.kind !== "GENERAL") {
        return NextResponse.json(
          {
            error: "Set a packaging alert level in whole numbers",
            code: "WHOLE_NUMBER_REQUIRED",
          },
          { status: 400 },
        );
      }
    }
    // An active product still sold in this carton or packet would keep
    // using it up on every sale, so packaging in use can't be switched off.
    if (body.isActive === false) {
      const users = await prisma.product
        .findMany({
          where: {
            isActive: true,
            OR: [
              { packetMaterialId: params?.id },
              { cartonMaterialId: params?.id },
            ],
          },
          select: { name: true, cartonMaterialId: true },
        })
        .then((rows) => SortByProductOrder(rows, (row) => row.name));
      if (users.length > 0) {
        const noun = users[0].cartonMaterialId === params?.id ? "crt" : "pkt";
        const one = users.length === 1;
        return NextResponse.json(
          {
            error: `${users.map((user) => user.name).join(", ")} ${one ? "is" : "are"} still sold in this ${noun}. Move ${one ? "it" : "them"} to another ${noun} or deactivate ${one ? "it" : "them"} first.`,
            code: noun === "crt" ? "CARTON_IN_USE" : "PACKET_IN_USE",
          },
          { status: 409 },
        );
      }
    }
    try {
      const material = await prisma.rawMaterial.update({
        where: { id: params?.id },
        data: body,
        include: MATERIAL_USED_BY_INCLUDE,
      });
      return ToRawMaterialDTO(material);
    } catch (err) {
      if (err instanceof Prisma.PrismaClientKnownRequestError) {
        if (err.code === "P2002") {
          return NextResponse.json(
            { error: "A raw material with that name already exists" },
            { status: 409 },
          );
        }
        if (err.code === "P2025") {
          return NextResponse.json(
            { error: "Raw material not found" },
            { status: 404 },
          );
        }
      }
      throw err;
    }
  },
});
