import type { Tone } from "@/components/ui/tone-badge";
import type { RawMaterialKind } from "./material-units";

export type MaterialEntryType =
  | "RECEIVED"
  | "CONSUMED"
  | "ADJUSTMENT"
  | "SALE_USE"
  | "SALE_VOID"
  | "SALE_RESTORE";

export const MATERIAL_ENTRY_META: Record<
  MaterialEntryType,
  { label: string; tone: Tone }
> = {
  RECEIVED: { label: "Received", tone: "good" },
  CONSUMED: { label: "Used in production", tone: "info" },
  ADJUSTMENT: { label: "Stock count", tone: "warning" },
  SALE_USE: { label: "Used in sale", tone: "info" },
  SALE_VOID: { label: "Sale voided", tone: "neutral" },
  SALE_RESTORE: { label: "Sale restored", tone: "info" },
};

export const MATERIAL_KIND_BADGE: Record<
  RawMaterialKind,
  { label: string; tone: Tone }
> = {
  GENERAL: { label: "Raw material", tone: "neutral" },
  CARTON: { label: "Carton", tone: "info" },
  PACKET: { label: "Packet", tone: "info" },
};

// RECEIVED/CONSUMED/SALE_* store a positive magnitude (direction implied
// by type); ADJUSTMENT stores the signed difference — see schema.prisma.
export function MaterialEntryDelta(type: string, quantityKg: string): number {
  const quantity = Number(quantityKg);
  if (type === "CONSUMED" || type === "SALE_USE" || type === "SALE_RESTORE") {
    return -quantity;
  }
  return quantity;
}
