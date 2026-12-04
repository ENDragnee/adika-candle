import { ResolveSoldAt } from "@/features/system/server/period-lock";
import { prisma } from "@/lib/prisma";
import { EffectiveDate } from "@/lib/received-date";
import { DomainError } from "@/lib/server/domain-error";
import { WITH_SALE_RELATIONS_INCLUDE } from "../validators/sale.schema";

// Corrects the day a sale was made, and moves its SALE stock entry and
// SALE_USE packaging entries to the same day so stock and packaging
// reports still line up. Only the date moves: amounts, quantities and
// running balances stay as recorded. A voided sale is left alone (it
// counts nowhere); restore it first. Returns the sale before and after,
// for the activity log.
export async function ChangeSaleSoldDate(input: {
  saleId: string;
  soldDate: string;
}) {
  const sale = await prisma.sale.findUnique({ where: { id: input.saleId } });
  if (!sale) {
    throw new DomainError("Sale not found", 404, "NOT_FOUND");
  }
  if (sale.voidedAt) {
    throw new DomainError(
      "This sale is voided. Restore it before changing its date",
      409,
      "SALE_VOIDED",
    );
  }
  const previous = EffectiveDate(sale);
  const soldAt = await ResolveSoldAt(input.soldDate, previous);
  const updated = await prisma.$transaction(async (tx) => {
    await tx.stockLedgerEntry.updateMany({
      where: { saleId: sale.id, type: "SALE" },
      data: { soldAt },
    });
    await tx.rawMaterialLedgerEntry.updateMany({
      where: { saleId: sale.id, type: "SALE_USE" },
      data: { soldAt },
    });
    return tx.sale.update({
      where: { id: sale.id },
      data: { soldAt },
      include: WITH_SALE_RELATIONS_INCLUDE,
    });
  });
  return { previous, sale: updated };
}
