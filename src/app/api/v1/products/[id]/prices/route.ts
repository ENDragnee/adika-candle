import { NextResponse } from "next/server";
import {
  CanSeePrice,
  PRICE_PERMISSION,
} from "@/features/products/price-access";
import type { SetNewPriceInput } from "@/features/products/validators/price.schema";
import {
  PriceSchema,
  SetNewPriceInputSchema,
  ToPriceDTO,
} from "@/features/products/validators/price.schema";
import { Prisma } from "@/generated/prisma/client";
import { ProductName } from "@/lib/activity/names";
import { CreateApiRoute } from "@/lib/api-handlers/rest.handler";
import { PerKg } from "@/lib/carton-decimal";
import {
  BuildPaginationMeta,
  PaginatedResponseSchema,
  type PaginationQuery,
  PaginationQuerySchema,
  ToSkipTake,
} from "@/lib/pagination";
import { prisma } from "@/lib/prisma";

type Params = { id: string };

export const GET = CreateApiRoute<PaginationQuery, Params>({
  moduleName: "products.prices",
  schema: PaginationQuerySchema,
  // Price history is price data: product:price, not product:read (the
  // Inventory Manager reads products but sees no prices).
  requiresAuth: { status: true, permission: PRICE_PERMISSION },
  responseSchema: PaginatedResponseSchema(PriceSchema),
  handler: async (query, _session, params) => {
    const where = { productId: params?.id };
    const product = await prisma.product.findUnique({
      where: { id: params?.id },
      select: { cartonSize: true },
    });
    const size = product?.cartonSize ?? "NORMAL";

    const [prices, total] = await Promise.all([
      prisma.price.findMany({
        where,
        orderBy: { effectiveFrom: "desc" },
        ...ToSkipTake(query),
      }),
      prisma.price.count({ where }),
    ]);
    return {
      data: prices.map((row) => ToPriceDTO(row, size)),
      pagination: BuildPaginationMeta(query, total),
    };
  },
});

export const POST = CreateApiRoute<SetNewPriceInput, Params>({
  moduleName: "products.prices",
  schema: SetNewPriceInputSchema,
  requiresAuth: { status: true, permission: "product:manage" },
  responseSchema: PriceSchema,
  activity: async ({ body, params }) => {
    const name = await ProductName(params?.id);
    return {
      type: "pricing",
      action: "price.set",
      message: `Set the price of ${name} to ETB ${body.amountPerCarton} per crt`,
      entityType: "product",
      entityId: params?.id,
      entityLabel: name,
      changes: { amountPerCarton: body.amountPerCarton },
    };
  },
  handler: async (body, session, params) => {
    // Setting a price needs product:manage *and* product:price —
    // requiresAuth's string[] means any-of, so the second is checked here.
    if (!CanSeePrice(session?.permissions)) {
      return NextResponse.json(
        {
          error: "You don't have permission to do this.",
          code: "FORBIDDEN",
        },
        { status: 403 },
      );
    }

    const productId = params?.id;

    if (!productId) {
      return NextResponse.json({ error: "Product not found" }, { status: 404 });
    }

    const product = await prisma.product.findUnique({
      where: { id: productId },
    });

    if (!product) {
      return NextResponse.json({ error: "Product not found" }, { status: 404 });
    }

    // requiresAuth.status guarantees a session with an id by the time the
    // handler runs — see CreateApiRoute's 401 check.
    const createdById = session?.id;

    if (!createdById) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    // Close the prior active price and insert the new one in the same
    // transaction — never mutate an existing row's amountPerKg, per
    // docs/epics/02-categories-products-pricing.md.
    const price = await prisma.$transaction(async (tx) => {
      const now = new Date();

      await tx.price.updateMany({
        where: { productId, effectiveTo: null },
        data: { effectiveTo: now },
      });

      return tx.price.create({
        data: {
          productId,
          amountPerKg: PerKg(
            new Prisma.Decimal(body.amountPerCarton),
            product.cartonSize,
          ),
          effectiveFrom: now,
          createdById,
        },
      });
    });

    return ToPriceDTO(price, product.cartonSize);
  },
});
