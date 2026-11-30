import {
  CreatePackagingMaterial,
  FindPackagingMaterial,
} from "@/features/raw-materials/server/material-movements";
import type { Prisma } from "@/generated/prisma/client";
import { DefaultPackagingName, type PackagingKind } from "@/lib/packing";
import type { PackagingChoice } from "../validators/product.schema";

type Tx = Prisma.TransactionClient;

// The carton or packet material a product is linked to. "New" makes the
// product its own ("<product> crt" / "<product> pkt" unless a name is
// typed); "existing" shares one another product already uses.
export async function ResolvePackaging(
  tx: Tx,
  kind: PackagingKind,
  choice: PackagingChoice,
  productName: string,
) {
  if (choice.mode === "EXISTING") {
    return FindPackagingMaterial(tx, kind, choice.materialId);
  }
  return CreatePackagingMaterial(
    tx,
    kind,
    choice.name?.trim() || DefaultPackagingName(kind, productName),
  );
}

// Renaming a product renames its carton or packet too, but only while it
// is the product's own (no other product uses it) and still has the
// default name — a shared one or one renamed by hand keeps its name.
// Skipped when the new name is already taken by another material.
export async function RenameOwnPackaging(
  tx: Tx,
  kind: PackagingKind,
  input: {
    materialId: string | null;
    oldName: string;
    newName: string;
  },
) {
  if (!input.materialId || input.oldName === input.newName) return;
  const material = await tx.rawMaterial.findUnique({
    where: { id: input.materialId },
    include: {
      _count: { select: { packetProducts: true, cartonProducts: true } },
    },
  });
  if (!material) return;
  const users =
    kind === "CARTON"
      ? material._count.cartonProducts
      : material._count.packetProducts;
  if (users !== 1) return;
  if (material.name !== DefaultPackagingName(kind, input.oldName)) return;

  const name = DefaultPackagingName(kind, input.newName);
  const taken = await tx.rawMaterial.findFirst({
    where: {
      name: { equals: name, mode: "insensitive" },
      id: { not: material.id },
    },
  });
  if (taken) return;
  await tx.rawMaterial.update({ where: { id: material.id }, data: { name } });
}
