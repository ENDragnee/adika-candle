import type { Prisma } from "@/generated/prisma/client";
import { DomainError } from "@/lib/server/domain-error";
import {
  FormatMaterialQuantity,
  type RawMaterialKind,
} from "../material-units";

// Hard blocks on material balances (2026-11-28, reversing "low packaging
// never blocks a sale"): a sale is refused when the carton or packet
// balance can't cover it, and accepting stock is refused when the Wax
// balance can't cover the wax it uses. The check runs on the balance the
// atomic increment returns (ApplyMaterialDelta), inside the same
// transaction as the write — a negative result means the balance before
// couldn't cover it, and throwing rolls the whole write back. Two
// concurrent writers serialize on the balance row, so neither can slip
// past the other.

export interface MaterialShortage {
  materialId: string;
  materialName: string;
  kind: RawMaterialKind;
  // In the material's unit: kg, crt or pkt.
  needed: string;
  available: string;
  short: string;
}

// Null when the balance after the write is still at or above zero.
export function ShortageAfter(
  material: { id: string; name: string; kind: RawMaterialKind },
  needed: Prisma.Decimal,
  balanceAfter: Prisma.Decimal,
): MaterialShortage | null {
  if (!balanceAfter.lessThan(0)) return null;
  return {
    materialId: material.id,
    materialName: material.name,
    kind: material.kind,
    needed: needed.toString(),
    available: balanceAfter.plus(needed).toString(),
    short: balanceAfter.negated().toString(),
  };
}

// "Marel pkt: 40 pkt on hand, 60 pkt needed (20 pkt short)".
export function DescribeShortage(shortage: MaterialShortage): string {
  const Format = (value: string) =>
    FormatMaterialQuantity(value, shortage.kind);
  return `${shortage.materialName}: ${Format(shortage.available)} on hand, ${Format(shortage.needed)} needed (${Format(shortage.short)} short)`;
}

export type ShortageCode = "INSUFFICIENT_PACKAGING" | "INSUFFICIENT_WAX";

// 409 with `shortages` in the body, so the dialogs can say which
// material is short and by how much. Not the confirmable
// INSUFFICIENT_STOCK / allowOversell flow — nothing overrides it.
export function ShortageError(
  code: ShortageCode,
  lead: string,
  shortages: MaterialShortage[],
): DomainError {
  return new DomainError(
    `${lead} — ${shortages.map(DescribeShortage).join("; ")}.`,
    409,
    code,
    { shortages },
  );
}
