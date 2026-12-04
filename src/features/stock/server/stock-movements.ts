import { NotifyRecorderOfCorrection } from "@/features/notifications/server/correction-notice";
import {
  ConsumeWaxForProduction,
  CorrectionFields,
  LaterThan,
  RewriteMaterialEntryQuantity,
} from "@/features/raw-materials/server/material-movements";
import {
  ShortageAfter,
  ShortageError,
} from "@/features/raw-materials/server/material-shortage";
import {
  AssertEntryPeriodOpen,
  ResolveReceivedAt,
} from "@/features/system/server/period-lock";
import { Prisma } from "@/generated/prisma/client";
import { CartonsString, KgFromCartons } from "@/lib/carton-decimal";
import { ApplyStockDelta, CorrectStockBalance } from "@/lib/ledger-balance";
import { FormatPacking, KG_PER_CARTON } from "@/lib/packing";
import { prisma } from "@/lib/prisma";
import { EffectiveDate } from "@/lib/received-date";
import { DomainError } from "@/lib/server/domain-error";
import { WITH_CARTON_SIZE_INCLUDE } from "../validators/stock.schema";

// Stock counts (Epic 21). The ledger records the *difference* between
// the count and the recorded balance as a signed ADJUSTMENT, so the
// ledger keeps summing to the balance. The balance row is locked while
// the difference is computed, so a sale landing mid-count can't make the
// adjustment overshoot. Counted in cartons (packets and pieces arrive as
// carton fractions), stored in kg like every other stock figure.
export async function RecordStockCount(input: {
  productId: string;
  countedCartons: number;
  reason: string;
  createdById: string;
}) {
  const product = await prisma.product.findUnique({
    where: { id: input.productId },
  });
  if (!product) throw new DomainError("Product not found", 404, "NOT_FOUND");
  const countedKg = KgFromCartons(
    new Prisma.Decimal(input.countedCartons),
    product.cartonSize,
  );

  return prisma.$transaction(async (tx) => {
    await tx.stockBalance.upsert({
      where: { productId: input.productId },
      create: { productId: input.productId, quantityKg: 0 },
      update: {},
    });
    await tx.$queryRaw`
      SELECT id FROM stock_balance WHERE "productId" = ${input.productId} FOR UPDATE
    `;
    const current = await tx.stockBalance.findUniqueOrThrow({
      where: { productId: input.productId },
    });
    const delta = countedKg.minus(current.quantityKg);
    const balanceAfterKg = await ApplyStockDelta(tx, input.productId, delta);

    return tx.stockLedgerEntry.create({
      data: {
        productId: input.productId,
        type: "ADJUSTMENT",
        quantityKg: delta,
        balanceAfterKg,
        note: input.reason,
        createdById: input.createdById,
      },
      include: WITH_CARTON_SIZE_INCLUDE,
    });
  });
}

// Inbound stock from production (Epic 4), in cartons. The wax that went
// into it (cartons × kg per carton) is taken off the Wax balance in the
// same transaction, so nobody records raw-material use by hand. Refused
// (409 INSUFFICIENT_WAX) when the Wax balance can't cover it.
export async function AcceptStock(input: {
  productId: string;
  cartons: number;
  note?: string;
  // The day it came in (ResolveReceivedAt); now when omitted.
  receivedAt?: Date;
  createdById: string;
}) {
  const product = await prisma.product.findUnique({
    where: { id: input.productId },
  });
  if (!product) throw new DomainError("Product not found", 404, "NOT_FOUND");
  if (!product.isActive) {
    throw new DomainError(
      "This product is inactive — reactivate it before accepting stock",
      400,
      "PRODUCT_INACTIVE",
    );
  }

  const cartons = new Prisma.Decimal(input.cartons);
  const quantityKg = KgFromCartons(cartons, product.cartonSize);
  const receivedAt = input.receivedAt ?? new Date();
  return prisma.$transaction(async (tx) => {
    const balanceAfterKg = await ApplyStockDelta(
      tx,
      input.productId,
      quantityKg,
    );
    const entry = await tx.stockLedgerEntry.create({
      data: {
        productId: input.productId,
        type: "ACCEPT",
        quantityKg,
        balanceAfterKg,
        inputQuantity: cartons,
        inputUnitName: "CARTON",
        inputRatioToKg: KG_PER_CARTON[product.cartonSize],
        note: input.note,
        receivedAt,
        createdById: input.createdById,
      },
      include: WITH_CARTON_SIZE_INCLUDE,
    });
    await ConsumeWaxForProduction(tx, {
      quantityKg,
      note: `Made ${cartons.toString()} crt of ${product.name}`,
      createdById: input.createdById,
      stockEntryId: entry.id,
      receivedAt,
    });
    return entry;
  });
}

// Corrects the day accepted stock came in (ACCEPT entries only), and
// moves the wax it used to the same day so the wax check still lines up.
// Only the date moves: quantities and running balances stay as recorded.
// Returns the entry before and after, for the activity log.
export async function ChangeStockReceivedDate(input: {
  productId: string;
  entryId: string;
  receivedDate: string;
}) {
  const entry = await prisma.stockLedgerEntry.findUnique({
    where: { id: input.entryId },
  });
  if (!entry || entry.productId !== input.productId) {
    throw new DomainError("Entry not found", 404, "NOT_FOUND");
  }
  if (entry.type !== "ACCEPT") {
    throw new DomainError(
      "Only accepted stock's received date can be changed",
      400,
      "NOT_A_RECEIPT",
    );
  }
  const previous = EffectiveDate(entry);
  const receivedAt = await ResolveReceivedAt(input.receivedDate, previous);
  const updated = await prisma.$transaction(async (tx) => {
    await tx.rawMaterialLedgerEntry.updateMany({
      where: { stockEntryId: entry.id },
      data: { receivedAt },
    });
    return tx.stockLedgerEntry.update({
      where: { id: entry.id },
      data: { receivedAt },
      include: WITH_CARTON_SIZE_INCLUDE,
    });
  });
  return { previous, entry: updated };
}

// Corrects mistyped accepted stock (ACCEPT entries only, 2026-12-04 — see
// docs/DECISIONS.md, "Correcting a mistyped quantity"). The entry takes
// the right number of cartons in place; the stock balance and every later
// entry's balanceAfterKg move by the difference, and the wax it used is
// corrected the same way, so Analytics → Production and the wax check
// file the right figures under the day it came in. More cartons need the
// wax to cover them (409 INSUFFICIENT_WAX, like accepting stock). Fewer
// cartons may leave stock negative when some was sold since; that is
// shown as Negative, the same as an oversell.
//
// The stock balance row is locked first and the entry (with its wax) is
// read after the lock, inside the transaction, so two corrections of one
// entry run one after the other and each works out its difference from
// the figure the other left. An accept with no linked wax entry (recorded
// before 2026-12-02 and not matched by the seed backfill) still has its
// stock corrected; waxCorrected is then false and the caller says so.
// Returns the quantity before, the updated entry and waxCorrected, for
// the activity log.
export async function CorrectStockQuantity(input: {
  productId: string;
  entryId: string;
  cartons: number;
  reason: string;
  correctedById: string;
}) {
  const correction = {
    reason: input.reason,
    correctedById: input.correctedById,
    at: new Date(),
  };

  return prisma.$transaction(async (tx) => {
    await tx.$queryRaw`
      SELECT id FROM stock_balance WHERE "productId" = ${input.productId} FOR UPDATE
    `;
    const entry = await tx.stockLedgerEntry.findUnique({
      where: { id: input.entryId },
      include: { product: true, waxEntries: true },
    });
    if (!entry || entry.productId !== input.productId) {
      throw new DomainError("Entry not found", 404, "NOT_FOUND");
    }
    if (entry.type !== "ACCEPT") {
      throw new DomainError(
        "Only accepted stock's quantity can be corrected. Void a sale, or record a stock count, for anything else",
        400,
        "NOT_A_RECEIPT",
      );
    }
    await AssertEntryPeriodOpen(EffectiveDate(entry));
    const cartons = new Prisma.Decimal(input.cartons);
    const quantityKg = KgFromCartons(cartons, entry.product.cartonSize);
    const delta = quantityKg.minus(entry.quantityKg);
    if (delta.isZero()) {
      throw new DomainError(
        "That's the quantity already recorded",
        400,
        "NO_CHANGE",
      );
    }

    await CorrectStockBalance(tx, entry.productId, delta);
    await tx.stockLedgerEntry.updateMany({
      where: { productId: entry.productId, ...LaterThan(entry) },
      data: { balanceAfterKg: { increment: delta } },
    });
    const corrected = await tx.stockLedgerEntry.update({
      where: { id: entry.id },
      data: {
        quantityKg,
        balanceAfterKg: { increment: delta },
        inputQuantity: cartons,
        ...CorrectionFields(entry, quantityKg, correction),
      },
      include: WITH_CARTON_SIZE_INCLUDE,
    });

    // The wax this stock used: one kg of wax per kg of candles, so it
    // moves by the same delta (more stock, more wax used).
    let waxCorrected = false;
    for (const wax of entry.waxEntries) {
      if (wax.type !== "CONSUMED") continue;
      waxCorrected = true;
      const { balanceAfter } = await RewriteMaterialEntryQuantity(
        tx,
        wax,
        wax.quantityKg.plus(delta),
        delta.negated(),
        correction,
        `Made ${cartons.toString()} crt of ${entry.product.name}`,
      );
      if (delta.isPositive() && balanceAfter.isNegative()) {
        const material = await tx.rawMaterial.findUniqueOrThrow({
          where: { id: wax.materialId },
        });
        const shortage = ShortageAfter(material, delta, balanceAfter);
        if (shortage) {
          throw ShortageError(
            "INSUFFICIENT_WAX",
            "Not enough wax for the extra stock. Record the wax delivery first",
            [shortage],
          );
        }
      }
    }
    await NotifyRecorderOfCorrection(tx, {
      subject: "PRODUCT",
      subjectId: entry.productId,
      entryId: entry.id,
      recordedById: entry.createdById,
      correctedById: input.correctedById,
      itemName: entry.product.name,
      noun: "receipt",
      receivedOn: EffectiveDate(entry),
      from: FormatPacking(
        CartonsString(entry.quantityKg, entry.product.cartonSize),
        "CARTON",
      ),
      to: FormatPacking(cartons.toString(), "CARTON"),
      reason: input.reason,
    });
    return {
      previousQuantityKg: entry.quantityKg,
      entry: corrected,
      waxCorrected,
    };
  });
}
