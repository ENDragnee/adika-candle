import {
  CreatePacketMaterial,
  FindPacketMaterial,
} from "@/features/raw-materials/server/material-movements";
import type { Prisma } from "@/generated/prisma/client";
import { DefaultPacketName } from "@/lib/packing";
import type { PacketChoice } from "../validators/product.schema";

type Tx = Prisma.TransactionClient;

// The packet material a product is linked to. "New" makes the product its
// own packet (named "<product> packet" unless a name is typed); "existing"
// shares one another product already uses.
export async function ResolvePacket(
  tx: Tx,
  choice: PacketChoice,
  productName: string,
) {
  if (choice.mode === "EXISTING") {
    return FindPacketMaterial(tx, choice.materialId);
  }
  return CreatePacketMaterial(
    tx,
    choice.name?.trim() || DefaultPacketName(productName),
  );
}

// Renaming a product renames its packet too, but only while the packet is
// the product's own (no other product uses it) and still has the default
// name — a shared packet or one renamed by hand keeps its name. Skipped
// when the new name is already taken by another material.
export async function RenameOwnPacket(
  tx: Tx,
  input: {
    packetMaterialId: string | null;
    oldName: string;
    newName: string;
  },
) {
  if (!input.packetMaterialId || input.oldName === input.newName) return;
  const packet = await tx.rawMaterial.findUnique({
    where: { id: input.packetMaterialId },
    include: { _count: { select: { packetProducts: true } } },
  });
  if (!packet || packet._count.packetProducts !== 1) return;
  if (packet.name !== DefaultPacketName(input.oldName)) return;

  const name = DefaultPacketName(input.newName);
  const taken = await tx.rawMaterial.findFirst({
    where: {
      name: { equals: name, mode: "insensitive" },
      id: { not: packet.id },
    },
  });
  if (taken) return;
  await tx.rawMaterial.update({ where: { id: packet.id }, data: { name } });
}
