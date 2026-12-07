import { NextResponse } from "next/server";
import { MoneyAccessFor } from "@/features/products/price-access";
import { DEFAULT_PRODUCT_SORT } from "@/features/products/product-order";
import {
  FindProductPageInDefaultOrder,
  type ProductPageQuery,
} from "@/features/products/server/default-order";
import { ResolvePackaging } from "@/features/products/server/product-packaging";
import {
  ACTIVE_PRICE_INCLUDE,
  CreateProductInputSchema,
  ProductQuerySchema,
  ProductSchema,
  ToProductDTO,
} from "@/features/products/validators/product.schema";
import { Prisma } from "@/generated/prisma/client";
import { CreateApiRoute } from "@/lib/api-handlers/rest.handler";
import { GenerateCode } from "@/lib/generate-code";
import { DefaultLowStockThresholdKg } from "@/lib/packing";
import {
  BuildPaginationMeta,
  PaginatedResponseSchema,
  PaginationQuerySchema,
  ToSkipTake,
} from "@/lib/pagination";
import { prisma } from "@/lib/prisma";

const MAX_SKU_ATTEMPTS = 5;

function GenerateSku(): string {
  const code = GenerateCode();

  if (!code) {
    throw new Error("Failed to generate a product SKU");
  }

  return code;
}

const ProductsQuerySchema = ProductQuerySchema.extend(
  PaginationQuerySchema.shape,
);

export const GET = CreateApiRoute({
  moduleName: "products",
  schema: ProductsQuerySchema,
  requiresAuth: { status: true, permission: "product:read" },
  responseSchema: PaginatedResponseSchema(ProductSchema),
  handler: async (query, session) => {
    const where: Prisma.ProductWhereInput = query.search
      ? {
          OR: [
            { name: { contains: query.search, mode: "insensitive" } },
            { sku: { contains: query.search, mode: "insensitive" } },
          ],
        }
      : {};
    const { skip, take } = ToSkipTake(query);
    const FindPage = (page: ProductPageQuery) =>
      prisma.product.findMany({ ...page, include: ACTIVE_PRICE_INCLUDE });
    // The default sort is the owner's product order (Marel, Plus, Color,
    // Small, Medium, Big, Ashu, then the rest by name); any other sort is
    // a plain sort — see docs/DECISIONS.md, "Default product order".
    const [products, total] = await Promise.all([
      query.sort === DEFAULT_PRODUCT_SORT
        ? FindProductPageInDefaultOrder(where, { skip, take }, FindPage)
        : FindPage({
            where,
            orderBy: [{ [query.sort]: query.dir }, { id: "asc" }],
            skip,
            take,
          }),
      prisma.product.count({ where }),
    ]);
    return {
      data: products.map((product) =>
        ToProductDTO(product, MoneyAccessFor(session?.permissions)),
      ),
      pagination: BuildPaginationMeta(query, total),
    };
  },
});

export const POST = CreateApiRoute({
  moduleName: "products",
  schema: CreateProductInputSchema,
  requiresAuth: { status: true, permission: "product:manage" },
  responseSchema: ProductSchema,
  activity: ({ result }) => ({
    type: "catalog",
    action: "product.create",
    message: `Created product ${result.name}`,
    entityType: "product",
    entityId: result.id,
    entityLabel: result.name,
  }),
  handler: async (body, session) => {
    const category = await prisma.category.findUnique({
      where: { id: body.categoryId },
    });

    if (!category) {
      return NextResponse.json(
        { error: "Category not found" },
        { status: 404 },
      );
    }

    for (let attempt = 0; attempt < MAX_SKU_ATTEMPTS; attempt++) {
      try {
        // The product, its carton and its packet are made together, so a
        // product is never left without them.
        const product = await prisma.$transaction(async (tx) => {
          const carton = await ResolvePackaging(
            tx,
            "CARTON",
            body.carton,
            body.name,
          );
          const packet = await ResolvePackaging(
            tx,
            "PACKET",
            body.packet,
            body.name,
          );
          return tx.product.create({
            data: {
              name: body.name,
              categoryId: body.categoryId,
              cartonSize: body.cartonSize,
              // Every product starts with the 2 crt alert level.
              lowStockThresholdKg: DefaultLowStockThresholdKg(body.cartonSize),
              sku: GenerateSku(),
              cartonMaterialId: carton.id,
              packetMaterialId: packet.id,
            },
            include: ACTIVE_PRICE_INCLUDE,
          });
        });
        return ToProductDTO(product, MoneyAccessFor(session?.permissions));
      } catch (err) {
        const isSkuCollision =
          err instanceof Prisma.PrismaClientKnownRequestError &&
          err.code === "P2002";

        if (!isSkuCollision || attempt === MAX_SKU_ATTEMPTS - 1) {
          throw err;
        }
      }
    }

    // Unreachable — the loop above always returns or throws.
    return NextResponse.json(
      { error: "Internal Server Error" },
      { status: 500 },
    );
  },
});
