import { Prisma, type RawMaterialKind } from "@/generated/prisma/client";
import { ApplyMaterialDelta } from "@/lib/ledger-balance";
import {
  CARTON_MATERIAL_NAME,
  LEGACY_CARTON_MATERIAL_NAME,
  WAX_MATERIAL_NAME,
} from "@/lib/packing";
import { prisma } from "@/lib/prisma";
import { DomainError } from "@/lib/server/domain-error";
import { DEFAULT_MATERIAL_ALERT_LEVEL } from "../material-units";
import {
  type MaterialShortage,
  ShortageAfter,
  ShortageError,
} from "./material-shortage";

async function FindActiveMaterial(materialId: string) {
  const material = await prisma.rawMaterial.findUnique({
    where: { id: materialId },
  });
  if (!material) {
    throw new DomainError("Raw material not found", 404, "NOT_FOUND");
  }
  return material;
}

type Tx = Prisma.TransactionClient;

// The material production draws from. Every carton is almost all wax (the
// wick is negligible), so accepting N cartons consumes N × kg-per-carton
// of it — see src/lib/packing.ts. Matched by name (WAX_MATERIAL_NAME); created
// on first use so production never fails for want of a catalog row.

export async function FindWaxMaterial(tx: Tx | typeof prisma) {
  const existing = await tx.rawMaterial.findFirst({
    where: { name: { equals: WAX_MATERIAL_NAME, mode: "insensitive" } },
  });
  return (
    existing ??
    tx.rawMaterial.create({
      data: {
        name: WAX_MATERIAL_NAME,
        lowStockThreshold: DEFAULT_MATERIAL_ALERT_LEVEL.GENERAL,
      },
    })
  );
}

// Written by AcceptStock inside its own transaction. Refused
// (INSUFFICIENT_WAX) when the Wax balance can't cover it — before
// 2026-11-28 the balance was allowed to go negative. A wax count still
// shows any gap as under-production in Analytics → Production.
export async function ConsumeWaxForProduction(
  tx: Tx,
  input: { quantityKg: Prisma.Decimal; note: string; createdById: string },
) {
  const wax = await FindWaxMaterial(tx);
  const balanceAfterKg = await ApplyMaterialDelta(
    tx,
    wax.id,
    input.quantityKg.negated(),
  );
  const shortage = ShortageAfter(wax, input.quantityKg, balanceAfterKg);
  if (shortage) {
    throw ShortageError(
      "INSUFFICIENT_WAX",
      "Not enough wax to accept this stock. Record the wax delivery first",
      [shortage],
    );
  }
  return tx.rawMaterialLedgerEntry.create({
    data: {
      materialId: wax.id,
      type: "CONSUMED",
      quantityKg: input.quantityKg,
      balanceAfterKg,
      note: input.note,
      createdById: input.createdById,
    },
  });
}

// The one carton material every product shares. Found by kind; a
// material already named "crt" or "Carton" is taken over as the carton (so a
// hand-made catalog row isn't duplicated); created on first use otherwise,
// like Wax.
export async function FindCartonMaterial(tx: Tx | typeof prisma) {
  const existing = await tx.rawMaterial.findFirst({
    where: { kind: "CARTON" },
    orderBy: { createdAt: "asc" },
  });
  if (existing) return existing;
  const named = await tx.rawMaterial.findFirst({
    where: {
      OR: [CARTON_MATERIAL_NAME, LEGACY_CARTON_MATERIAL_NAME].map((name) => ({
        name: { equals: name, mode: "insensitive" as const },
      })),
    },
  });
  if (named) {
    return tx.rawMaterial.update({
      where: { id: named.id },
      data: { kind: "CARTON" },
    });
  }
  return tx.rawMaterial.create({
    data: {
      name: CARTON_MATERIAL_NAME,
      kind: "CARTON",
      lowStockThreshold: DEFAULT_MATERIAL_ALERT_LEVEL.CARTON,
    },
  });
}

// A new product's own packet material. A name already taken by a packet
// is reused (two products typed with the same packet name share it); a
// name taken by any other material is refused.
export async function CreatePacketMaterial(tx: Tx, name: string) {
  const existing = await tx.rawMaterial.findFirst({
    where: { name: { equals: name, mode: "insensitive" } },
  });
  if (existing) {
    if (existing.kind === "PACKET") return existing;
    throw new DomainError(
      `"${existing.name}" is already a raw material that isn't a packet — pick another packet name`,
      409,
      "PACKET_NAME_TAKEN",
    );
  }
  return tx.rawMaterial.create({
    data: {
      name,
      kind: "PACKET",
      lowStockThreshold: DEFAULT_MATERIAL_ALERT_LEVEL.PACKET,
    },
  });
}

// An existing packet a product is being linked to.
export async function FindPacketMaterial(tx: Tx | typeof prisma, id: string) {
  const material = await tx.rawMaterial.findUnique({ where: { id } });
  if (!material || material.kind !== "PACKET") {
    throw new DomainError("Packet not found", 404, "NOT_FOUND");
  }
  if (!material.isActive) {
    throw new DomainError("This packet is inactive", 400, "MATERIAL_INACTIVE");
  }
  return material;
}

// Written by RecordSale inside its own transaction: the cartons and
// packets the sale took off the shelf (PackagingForSale). Refused
// (INSUFFICIENT_PACKAGING) when the carton or packet balance can't cover
// it — before 2026-11-28 the balance was allowed to go negative. Every
// shortage is reported at once, so the seller sees both when both are
// short.
export async function UsePackagingForSale(
  tx: Tx,
  input: {
    saleId: string;
    referenceCode: string;
    cartons: number;
    packets: number;
    packetMaterialId: string | null;
    createdById: string;
  },
) {
  const uses: { materialId: string; quantity: number }[] = [];
  if (input.cartons > 0) {
    const carton = await FindCartonMaterial(tx);
    uses.push({ materialId: carton.id, quantity: input.cartons });
  }
  if (input.packets > 0 && input.packetMaterialId) {
    uses.push({ materialId: input.packetMaterialId, quantity: input.packets });
  }

  const shortages: MaterialShortage[] = [];
  for (const use of uses) {
    const quantity = new Prisma.Decimal(use.quantity);
    const balanceAfterKg = await ApplyMaterialDelta(
      tx,
      use.materialId,
      quantity.negated(),
    );
    const shortage = await CheckShortage(
      tx,
      use.materialId,
      quantity,
      balanceAfterKg,
    );
    if (shortage) shortages.push(shortage);
    await tx.rawMaterialLedgerEntry.create({
      data: {
        materialId: use.materialId,
        type: "SALE_USE",
        quantityKg: quantity,
        balanceAfterKg,
        note: `Sale ${input.referenceCode}`,
        saleId: input.saleId,
        createdById: input.createdById,
      },
    });
  }
  if (shortages.length > 0) {
    throw ShortageError(
      "INSUFFICIENT_PACKAGING",
      "Not enough packaging for this sale. Record the delivery first",
      shortages,
    );
  }
}

// The shortage a write left behind, with the material's name for the
// message; null when the balance still covers it.
async function CheckShortage(
  tx: Tx,
  materialId: string,
  needed: Prisma.Decimal,
  balanceAfter: Prisma.Decimal,
): Promise<MaterialShortage | null> {
  if (!balanceAfter.lessThan(0)) return null;
  const material = await tx.rawMaterial.findUniqueOrThrow({
    where: { id: materialId },
    select: { id: true, name: true, kind: true },
  });
  return ShortageAfter(material, needed, balanceAfter);
}

// Undoes (SALE_VOID) or re-applies (SALE_RESTORE) the packaging a sale
// used, from its own SALE_USE rows — so the materials it actually took
// are returned, even if the product's packet has changed since. A void
// only gives packaging back and is never refused; a restore uses it
// again, so it is refused like a new sale when the balance can't cover it.
export async function ReversePackagingForSale(
  tx: Tx,
  input: {
    saleId: string;
    type: "SALE_VOID" | "SALE_RESTORE";
    note: string;
    createdById: string;
  },
) {
  const uses = await tx.rawMaterialLedgerEntry.findMany({
    where: { saleId: input.saleId, type: "SALE_USE" },
    orderBy: { createdAt: "asc" },
  });
  const shortages: MaterialShortage[] = [];
  for (const use of uses) {
    const delta =
      input.type === "SALE_VOID" ? use.quantityKg : use.quantityKg.negated();
    const balanceAfterKg = await ApplyMaterialDelta(tx, use.materialId, delta);
    if (input.type === "SALE_RESTORE") {
      const shortage = await CheckShortage(
        tx,
        use.materialId,
        use.quantityKg,
        balanceAfterKg,
      );
      if (shortage) shortages.push(shortage);
    }
    await tx.rawMaterialLedgerEntry.create({
      data: {
        materialId: use.materialId,
        type: input.type,
        quantityKg: use.quantityKg,
        balanceAfterKg,
        note: input.note,
        saleId: input.saleId,
        createdById: input.createdById,
      },
    });
  }
  if (shortages.length > 0) {
    throw ShortageError(
      "INSUFFICIENT_PACKAGING",
      "Not enough packaging to restore this sale. Record the delivery first, or leave it voided",
      shortages,
    );
  }
}

// Packaging is counted in whole pieces.
function AssertWholeForKind(
  material: { kind: RawMaterialKind },
  quantity: number,
) {
  if (material.kind !== "GENERAL" && !Number.isInteger(quantity)) {
    throw new DomainError(
      `Count ${material.kind === "CARTON" ? "cartons" : "packets"} in whole numbers`,
      400,
      "WHOLE_NUMBER_REQUIRED",
    );
  }
}

// Raw material arriving at the factory. Consumption is never entered by
// hand — it follows from accepted production (ConsumeWaxForProduction)
// and from sales (UsePackagingForSale). quantityKg is stored as a
// positive magnitude, in the material's unit (kg, or pieces).
export async function RecordMaterialReceipt(input: {
  materialId: string;
  quantityKg: number;
  note?: string;
  createdById: string;
}) {
  const material = await FindActiveMaterial(input.materialId);
  if (!material.isActive) {
    throw new DomainError(
      "This raw material is inactive",
      400,
      "MATERIAL_INACTIVE",
    );
  }
  AssertWholeForKind(material, input.quantityKg);
  const magnitude = new Prisma.Decimal(input.quantityKg);
  const delta = magnitude;

  return prisma.$transaction(async (tx) => {
    const balanceAfterKg = await ApplyMaterialDelta(
      tx,
      input.materialId,
      delta,
    );
    return tx.rawMaterialLedgerEntry.create({
      data: {
        materialId: input.materialId,
        type: "RECEIVED",
        quantityKg: magnitude,
        balanceAfterKg,
        note: input.note,
        createdById: input.createdById,
      },
    });
  });
}

// Stock count for a raw material (Epic 21) — same approach as
// RecordStockCount. ADJUSTMENT is the one raw-material entry type whose
// quantityKg is stored *signed* (the difference applied), since it has no
// implied direction.
export async function RecordMaterialCount(input: {
  materialId: string;
  countedKg: number;
  reason: string;
  createdById: string;
}) {
  const material = await FindActiveMaterial(input.materialId);
  AssertWholeForKind(material, input.countedKg);

  return prisma.$transaction(async (tx) => {
    await tx.rawMaterialBalance.upsert({
      where: { materialId: input.materialId },
      create: { materialId: input.materialId, quantityKg: 0 },
      update: {},
    });
    await tx.$queryRaw`
      SELECT id FROM raw_material_balance WHERE "materialId" = ${input.materialId} FOR UPDATE
    `;
    const current = await tx.rawMaterialBalance.findUniqueOrThrow({
      where: { materialId: input.materialId },
    });
    const delta = new Prisma.Decimal(input.countedKg).minus(current.quantityKg);
    const balanceAfterKg = await ApplyMaterialDelta(
      tx,
      input.materialId,
      delta,
    );

    return tx.rawMaterialLedgerEntry.create({
      data: {
        materialId: input.materialId,
        type: "ADJUSTMENT",
        quantityKg: delta,
        balanceAfterKg,
        note: input.reason,
        createdById: input.createdById,
      },
    });
  });
}
