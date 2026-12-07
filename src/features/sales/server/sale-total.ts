import { prisma } from "@/lib/prisma";
import type { SaleDTO } from "../validators/sale.schema";

// The sale's total for the activity log. The DTO leaves it out (null)
// for a caller without product:price, but the log is read by Managers,
// so it is looked up again rather than logged as missing.
export async function SaleTotalForLog(
  sale: Pick<SaleDTO, "id" | "totalAmount">,
): Promise<string> {
  if (sale.totalAmount !== null) return sale.totalAmount;
  const row = await prisma.sale.findUnique({
    where: { id: sale.id },
    select: { totalAmount: true },
  });
  return row?.totalAmount.toString() ?? "";
}
