import type { Prisma } from "@/generated/prisma/client";
import {
  PINNED_PRODUCT_NAMES,
  PinnedPageWindow,
  SortPinnedFirst,
} from "../product-order";

export interface ProductPageQuery {
  where: Prisma.ProductWhereInput;
  orderBy: Prisma.ProductOrderByWithRelationInput[];
  skip?: number;
  take?: number;
}

const IS_PINNED: Prisma.ProductWhereInput = {
  OR: PINNED_PRODUCT_NAMES.map((name) => ({
    name: { equals: name, mode: "insensitive" },
  })),
};

const BY_NAME: Prisma.ProductOrderByWithRelationInput[] = [
  { name: "asc" },
  { id: "asc" },
];

// One page of products in the default order (product-order.ts). Prisma
// can't order by a custom list, so the pinned products are fetched on
// their own (there are only a few) and the rest is paginated after them —
// see docs/DECISIONS.md, "Pinned products". `find` runs the query with
// the caller's include/select.
export async function FindProductPageInDefaultOrder<T extends { name: string }>(
  where: Prisma.ProductWhereInput,
  { skip, take }: { skip: number; take: number },
  find: (query: ProductPageQuery) => Promise<T[]>,
): Promise<T[]> {
  const pinned = SortPinnedFirst(
    await find({ where: { AND: [where, IS_PINNED] }, orderBy: BY_NAME }),
  );
  const page = PinnedPageWindow(skip, take, pinned.length);
  const rest =
    page.restTake > 0
      ? await find({
          where: { AND: [where, { NOT: IS_PINNED }] },
          orderBy: BY_NAME,
          skip: page.restSkip,
          take: page.restTake,
        })
      : [];
  return [...pinned.slice(page.pinnedStart, page.pinnedEnd), ...rest];
}
