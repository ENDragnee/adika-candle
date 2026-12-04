import { NotifyRecorderOfCorrection } from "@/features/notifications/server/correction-notice";
import {
  AssertEntryPeriodOpen,
  ResolveReceivedAt,
} from "@/features/system/server/period-lock";
import { Prisma, type RawMaterialKind } from "@/generated/prisma/client";
import {
  ApplyMaterialDelta,
  CorrectMaterialBalance,
} from "@/lib/ledger-balance";
import { type PackagingKind, WAX_MATERIAL_NAME } from "@/lib/packing";
import { prisma } from "@/lib/prisma";
import { EffectiveDate } from "@/lib/received-date";
import { DomainError } from "@/lib/server/domain-error";
import {
  DEFAULT_MATERIAL_ALERT_LEVEL,
  FormatMaterialQuantity,
} from "../material-units";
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
  input: {
    quantityKg: Prisma.Decimal;
    note: string;
    createdById: string;
    // The ACCEPT entry that made it, and its received day.
    stockEntryId?: string;
    receivedAt?: Date;
  },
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
      stockEntryId: input.stockEntryId,
      receivedAt: input.receivedAt,
      createdById: input.createdById,
    },
  });
}

const PACKAGING_NOUN: Record<PackagingKind, string> = {
  CARTON: "crt",
  PACKET: "pkt",
};

// A product's own carton or packet. A name already taken by packaging of
// the same kind is reused (two products typed with the same name share
// it); a name taken by any other material is refused.
export async function CreatePackagingMaterial(
  tx: Tx,
  kind: PackagingKind,
  name: string,
) {
  const noun = PACKAGING_NOUN[kind];
  const existing = await tx.rawMaterial.findFirst({
    where: { name: { equals: name, mode: "insensitive" } },
  });
  if (existing) {
    if (existing.kind === kind) return existing;
    throw new DomainError(
      `"${existing.name}" is already a raw material that isn't a ${noun} — pick another ${noun} name`,
      409,
      `${kind}_NAME_TAKEN`,
    );
  }
  return tx.rawMaterial.create({
    data: {
      name,
      kind,
      lowStockThreshold: DEFAULT_MATERIAL_ALERT_LEVEL[kind],
    },
  });
}

// An existing carton or packet a product is being linked to.
export async function FindPackagingMaterial(
  tx: Tx | typeof prisma,
  kind: PackagingKind,
  id: string,
) {
  const noun = PACKAGING_NOUN[kind];
  const material = await tx.rawMaterial.findUnique({ where: { id } });
  if (!material || material.kind !== kind) {
    throw new DomainError(`${noun} not found`, 404, "NOT_FOUND");
  }
  if (!material.isActive) {
    throw new DomainError(`This ${noun} is inactive`, 400, "MATERIAL_INACTIVE");
  }
  return material;
}

// Written by RecordSale inside its own transaction: the cartons and
// packets the sale took off the shelf (PackagingForSale), from the
// product's own carton and packet. Refused (INSUFFICIENT_PACKAGING) when
// the carton or packet balance can't cover it — before 2026-11-28 the
// balance was allowed to go negative. Every shortage is reported at once,
// so the seller sees both when both are short. A product with no carton
// or packet set uses none of it.
export async function UsePackagingForSale(
  tx: Tx,
  input: {
    saleId: string;
    referenceCode: string;
    cartons: number;
    packets: number;
    cartonMaterialId: string | null;
    packetMaterialId: string | null;
    // The sale's soldAt, so packaging is used on the day of the sale.
    soldAt: Date;
    createdById: string;
  },
) {
  const uses: { materialId: string; quantity: number }[] = [];
  if (input.cartons > 0 && input.cartonMaterialId) {
    uses.push({ materialId: input.cartonMaterialId, quantity: input.cartons });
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
        soldAt: input.soldAt,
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
      `Count ${material.kind === "CARTON" ? "crt" : "pkt"} in whole numbers`,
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
  // The day it arrived (ResolveReceivedAt); now when omitted.
  receivedAt?: Date;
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
        receivedAt: input.receivedAt ?? new Date(),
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

// Corrects the day a delivery arrived (RECEIVED entries only). Only the
// date moves: the quantity and the running balance stay as recorded.
// Returns the entry before and after, for the activity log.
export async function ChangeMaterialReceivedDate(input: {
  materialId: string;
  entryId: string;
  receivedDate: string;
}) {
  const entry = await prisma.rawMaterialLedgerEntry.findUnique({
    where: { id: input.entryId },
  });
  if (!entry || entry.materialId !== input.materialId) {
    throw new DomainError("Entry not found", 404, "NOT_FOUND");
  }
  if (entry.type !== "RECEIVED") {
    throw new DomainError(
      "Only a delivery's received date can be changed",
      400,
      "NOT_A_RECEIPT",
    );
  }
  const previous = EffectiveDate(entry);
  const receivedAt = await ResolveReceivedAt(input.receivedDate, previous);
  const updated = await prisma.rawMaterialLedgerEntry.update({
    where: { id: entry.id },
    data: { receivedAt },
    include: { sale: { select: { referenceCode: true } } },
  });
  return { previous, entry: updated };
}

export interface QuantityCorrection {
  reason: string;
  correctedById: string;
  at: Date;
}

// The correction columns for an entry taking `quantity`. originalQuantityKg
// keeps the first figure ever entered; correcting back to it clears the
// mark, since the row is right as first entered (the activity log keeps
// the trail).
export function CorrectionFields(
  entry: {
    quantityKg: Prisma.Decimal;
    originalQuantityKg: Prisma.Decimal | null;
  },
  quantity: Prisma.Decimal,
  correction: QuantityCorrection,
) {
  const first = entry.originalQuantityKg ?? entry.quantityKg;
  if (quantity.equals(first)) {
    return {
      originalQuantityKg: null,
      correctedAt: null,
      correctedById: null,
      correctionReason: null,
    };
  }
  return {
    originalQuantityKg: first,
    correctedAt: correction.at,
    correctedById: correction.correctedById,
    correctionReason: correction.reason,
  };
}

// The ledger rows after `entry` in ledger order, (createdAt, id): later
// createdAt, or the same createdAt and a greater id. A row written in the
// same millisecond still counts as after it, so its balanceAfterKg moves
// too. The ledger lists order by the same pair, so what is shifted is what
// is shown below the entry.
export function LaterThan(entry: { id: string; createdAt: Date }) {
  return {
    OR: [
      { createdAt: { gt: entry.createdAt } },
      { createdAt: entry.createdAt, id: { gt: entry.id } },
    ],
  };
}

// Rewrites one material entry's quantity in place (a quantity correction,
// 2026-12-04 — see docs/DECISIONS.md, "Correcting a mistyped quantity").
// `balanceDelta` is what the correction does to the balance: + for more
// received or less used, − otherwise. The balance moves first (atomic
// increment, which holds the balance row until the transaction ends, so
// no other write can land in between), then this entry's and every later
// entry's (LaterThan) balanceAfterKg move by the same amount, so the
// history still reads in sequence. originalQuantityKg keeps the first
// figure entered. Returns the updated entry and the new balance; the
// caller decides whether a negative balance is refused.
export async function RewriteMaterialEntryQuantity(
  tx: Tx,
  entry: {
    id: string;
    materialId: string;
    quantityKg: Prisma.Decimal;
    originalQuantityKg: Prisma.Decimal | null;
    createdAt: Date;
  },
  quantity: Prisma.Decimal,
  balanceDelta: Prisma.Decimal,
  correction: QuantityCorrection,
  // A new note, when the old one quotes the old quantity.
  note?: string,
) {
  // Not ApplyMaterialDelta: a correction is not a movement, so it leaves
  // the balance's updatedAt ("Last movement") alone.
  const balanceAfter = await CorrectMaterialBalance(
    tx,
    entry.materialId,
    balanceDelta,
  );
  await tx.rawMaterialLedgerEntry.updateMany({
    where: { materialId: entry.materialId, ...LaterThan(entry) },
    data: { balanceAfterKg: { increment: balanceDelta } },
  });
  const updated = await tx.rawMaterialLedgerEntry.update({
    where: { id: entry.id },
    data: {
      quantityKg: quantity,
      balanceAfterKg: { increment: balanceDelta },
      ...(note !== undefined && { note }),
      ...CorrectionFields(entry, quantity, correction),
    },
    include: { sale: { select: { referenceCode: true } } },
  });
  return { entry: updated, balanceAfter };
}

// Corrects a mistyped delivery (RECEIVED entries only): the entry takes
// the right quantity and the balance moves by the difference. Lowering it
// is refused when the material has already been used past what is left
// (MATERIAL_ALREADY_USED) — then the shelf disagrees with more than one
// entry, and a stock count is the right fix. The balance row is locked
// first and the entry read after the lock, so two corrections of one
// delivery run one after the other and the second works out its
// difference from what the first left. Returns the entry before and
// after, for the activity log.
export async function CorrectMaterialReceipt(input: {
  materialId: string;
  entryId: string;
  quantity: number;
  reason: string;
  correctedById: string;
}) {
  return prisma.$transaction(async (tx) => {
    await tx.$queryRaw`
      SELECT id FROM raw_material_balance WHERE "materialId" = ${input.materialId} FOR UPDATE
    `;
    const entry = await tx.rawMaterialLedgerEntry.findUnique({
      where: { id: input.entryId },
      include: { material: true },
    });
    if (!entry || entry.materialId !== input.materialId) {
      throw new DomainError("Entry not found", 404, "NOT_FOUND");
    }
    if (entry.type !== "RECEIVED") {
      throw new DomainError(
        "Only a delivery's quantity can be corrected. Use a stock count for anything else",
        400,
        "NOT_A_RECEIPT",
      );
    }
    AssertWholeForKind(entry.material, input.quantity);
    await AssertEntryPeriodOpen(EffectiveDate(entry));
    const quantity = new Prisma.Decimal(input.quantity);
    const delta = quantity.minus(entry.quantityKg);
    if (delta.isZero()) {
      throw new DomainError(
        "That's the quantity already recorded",
        400,
        "NO_CHANGE",
      );
    }

    const result = await RewriteMaterialEntryQuantity(
      tx,
      entry,
      quantity,
      delta,
      {
        reason: input.reason,
        correctedById: input.correctedById,
        at: new Date(),
      },
    );
    if (delta.isNegative() && result.balanceAfter.isNegative()) {
      const left = result.balanceAfter.minus(delta);
      throw new DomainError(
        `Only ${FormatMaterialQuantity(left.toString(), entry.material.kind)} of ${entry.material.name} is left, so this delivery can't be lowered by ${FormatMaterialQuantity(delta.negated().toString(), entry.material.kind)}. Record a stock count if the shelf disagrees`,
        409,
        "MATERIAL_ALREADY_USED",
      );
    }
    await NotifyRecorderOfCorrection(tx, {
      subject: "MATERIAL",
      subjectId: entry.materialId,
      entryId: entry.id,
      recordedById: entry.createdById,
      correctedById: input.correctedById,
      itemName: entry.material.name,
      noun: "delivery",
      receivedOn: EffectiveDate(entry),
      from: FormatMaterialQuantity(
        entry.quantityKg.toString(),
        entry.material.kind,
      ),
      to: FormatMaterialQuantity(quantity.toString(), entry.material.kind),
      reason: input.reason,
    });
    return { previousQuantity: entry.quantityKg, entry: result.entry };
  });
}
