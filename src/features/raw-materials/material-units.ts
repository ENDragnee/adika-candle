import { BUSINESS_LOCALE } from "@/configs/global-vars";
import { FormatKg, FormatSignedKg } from "@/lib/format";

// A raw material's kind decides the unit it is counted in: kg for
// general materials (Wax, Kir), crt for the shared carton, pkt for a
// product's packet. Balances and ledger rows store the count in that unit
// (the columns keep their `Kg` names). Client-safe: no Prisma imports.

export const RAW_MATERIAL_KINDS = ["GENERAL", "CARTON", "PACKET"] as const;
export type RawMaterialKind = (typeof RAW_MATERIAL_KINDS)[number];

export const MATERIAL_KIND_META: Record<
  RawMaterialKind,
  { label: string; unit: string; unitLabel: string; whole: boolean }
> = {
  GENERAL: { label: "Material", unit: "kg", unitLabel: "kg", whole: false },
  CARTON: { label: "Carton", unit: "crt", unitLabel: "cartons", whole: true },
  PACKET: { label: "Packet", unit: "pkt", unitLabel: "packets", whole: true },
};

export function IsPackaging(kind: RawMaterialKind): boolean {
  return kind !== "GENERAL";
}

type NumericInput = string | number | null | undefined;

const countFormatter = new Intl.NumberFormat(BUSINESS_LOCALE, {
  maximumFractionDigits: 2,
});

function ToNumber(value: NumericInput): number | null {
  if (value === null || value === undefined || value === "") return null;
  const parsed = typeof value === "number" ? value : Number(value);
  return Number.isFinite(parsed) ? parsed : null;
}

// "340 kg", "1,200 crt", "−15 pkt".
export function FormatMaterialQuantity(
  value: NumericInput,
  kind: RawMaterialKind,
  { signed = false } = {},
): string {
  if (kind === "GENERAL") {
    return signed ? FormatSignedKg(value) : FormatKg(value);
  }
  const number = ToNumber(value);
  if (number === null) return "—";
  const text = `${countFormatter.format(Math.abs(number))} ${MATERIAL_KIND_META[kind].unit}`;
  if (number < 0) return `−${text}`;
  return signed && number > 0 ? `+${text}` : text;
}
