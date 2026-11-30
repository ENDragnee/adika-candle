import { BUSINESS_LOCALE } from "@/configs/global-vars";
import type { SaleUnitMode } from "@/lib/feature-flags/flags";

// Packing math for the whole app. Stock is accepted in cartons; sales are
// entered in cartons, packets or both, as the sale-unit-mode flag allows.
// Pieces exist only for reading quantities back. Quantities are stored in
// kg — cartons × the product's
// kg per carton — so a carton of Plus and a carton of Normal stay
// distinct, and the kg figure doubles as the wax it took to make them.
// Client-safe: no Prisma imports.

export const PACKETS_PER_CARTON = 30;
export const PIECES_PER_PACKET = 8;
export const PIECES_PER_CARTON = PACKETS_PER_CARTON * PIECES_PER_PACKET;

export const CARTON_SIZES = ["NORMAL", "PLUS"] as const;
export type CartonSize = (typeof CARTON_SIZES)[number];

// Wax per carton; the wick (kir) is negligible.
export const KG_PER_CARTON: Record<CartonSize, number> = {
  NORMAL: 7,
  PLUS: 8.5,
};

export const CARTON_SIZE_META: Record<
  CartonSize,
  { label: string; description: string }
> = {
  NORMAL: { label: "Normal", description: "7 kg of wax per carton" },
  PLUS: { label: "Plus", description: "8.5 kg of wax per carton" },
};

// Every product's default low-stock alert level (owner's call,
// 2026-11-28): 2 cartons, stored in kg like every stock figure — 14 kg
// for Normal, 17 kg for Plus.
export const DEFAULT_LOW_STOCK_CARTONS = 2;

export function DefaultLowStockThresholdKg(size: CartonSize): number {
  return CartonsToKg(DEFAULT_LOW_STOCK_CARTONS, size);
}

// The raw material production draws from (matched case-insensitively).
export const WAX_MATERIAL_NAME = "Wax";

// The carton material every product shared until 2026-11-30, when each
// product got its own (DefaultCartonName). Named "crt" (before 2026-11-28,
// "Carton"); the seed only uses these to find and retire it.
export const SHARED_CARTON_NAMES = ["crt", "Carton"] as const;

// The packet material a new product gets unless it reuses one: "Marel pkt".
export function DefaultPacketName(productName: string): string {
  return `${productName.trim()} pkt`;
}

// The carton material a new product gets unless it reuses one: "Marel crt".
export function DefaultCartonName(productName: string): string {
  return `${productName.trim()} crt`;
}

// Cartons and packets are both packaging materials, named after the
// product by default.
export type PackagingKind = "CARTON" | "PACKET";

export function DefaultPackagingName(
  kind: PackagingKind,
  productName: string,
): string {
  return kind === "CARTON"
    ? DefaultCartonName(productName)
    : DefaultPacketName(productName);
}

// The name packets were given before 2026-11-28 ("Marel packet"); the
// seed renames those to DefaultPacketName.
export function LegacyPacketName(productName: string): string {
  return `${productName.trim()} packet`;
}

// Packaging one sale uses up. Every whole carton sold takes its carton
// and the 30 packets inside it; loose packets take only their packets —
// the carton they came out of is not counted. A fractional carton sale
// (2.5 crt) is 2 whole cartons plus 15 loose packets.
export function PackagingForSale(quantity: {
  cartons: number;
  packets: number;
}): { cartons: number; packets: number } {
  const totalPackets = Math.round(
    quantity.cartons * PACKETS_PER_CARTON + quantity.packets,
  );
  return {
    cartons: Math.floor(quantity.cartons),
    packets: totalPackets,
  };
}

export const PACKING_UNITS = ["CARTON", "PACKET", "PIECE"] as const;
export type PackingUnit = (typeof PACKING_UNITS)[number];

export const PACKING_UNIT_META: Record<
  PackingUnit,
  { label: string; short: string; perCarton: number }
> = {
  CARTON: { label: "Cartons", short: "crt", perCarton: 1 },
  PACKET: { label: "Packets", short: "pkt", perCarton: PACKETS_PER_CARTON },
  PIECE: { label: "Pieces", short: "pcs", perCarton: PIECES_PER_CARTON },
};

type NumericInput = string | number | null | undefined;

function ToNumber(value: NumericInput): number | null {
  if (value === null || value === undefined || value === "") return null;
  const parsed = typeof value === "number" ? value : Number(value);
  return Number.isFinite(parsed) ? parsed : null;
}

export function KgToCartons(kg: number, size: CartonSize): number {
  return kg / KG_PER_CARTON[size];
}

export function CartonsToKg(cartons: number, size: CartonSize): number {
  return cartons * KG_PER_CARTON[size];
}

// A carton figure expressed in another unit (12 cartons → 360 packets).
export function CartonsIn(cartons: number, unit: PackingUnit): number {
  return cartons * PACKING_UNIT_META[unit].perCarton;
}

const quantityFormatter = new Intl.NumberFormat(BUSINESS_LOCALE, {
  maximumFractionDigits: 2,
});

// "12.5 crt", "375 pkt", "3,000 pcs". Pieces are whole by definition.
export function FormatPacking(
  cartons: NumericInput,
  unit: PackingUnit = "CARTON",
  { signed = false } = {},
): string {
  const number = ToNumber(cartons);
  if (number === null) return "—";
  const value = CartonsIn(number, unit);
  const rounded = unit === "PIECE" ? Math.round(value) : value;
  const text = `${quantityFormatter.format(Math.abs(rounded))} ${PACKING_UNIT_META[unit].short}`;
  if (rounded < 0) return `−${text}`;
  return signed && rounded > 0 ? `+${text}` : text;
}

// Whole cartons + leftover packets + leftover pieces, rounded to the
// nearest piece. Sign is kept separately so a negative balance reads
// "−2 crt 5 pkt", not "−2 crt −5 pkt".
export function SplitPacking(cartons: number) {
  const totalPieces = Math.round(Math.abs(cartons) * PIECES_PER_CARTON);
  return {
    negative: cartons < 0 && totalPieces > 0,
    cartons: Math.floor(totalPieces / PIECES_PER_CARTON),
    packets: Math.floor((totalPieces % PIECES_PER_CARTON) / PIECES_PER_PACKET),
    pieces: totalPieces % PIECES_PER_PACKET,
  };
}

// "12 crt · 15 pkt · 3 pcs" — the remaining-stock reading. Zero parts are
// dropped except when everything is zero ("0 crt").
export function FormatPackingBreakdown(cartons: NumericInput): string {
  const number = ToNumber(cartons);
  if (number === null) return "—";
  const split = SplitPacking(number);
  const parts = [
    split.cartons > 0 && `${quantityFormatter.format(split.cartons)} crt`,
    split.packets > 0 && `${split.packets} pkt`,
    split.pieces > 0 && `${split.pieces} pcs`,
  ].filter(Boolean);
  const text = parts.length > 0 ? parts.join(" · ") : "0 crt";
  return split.negative ? `−${text}` : text;
}

// Cartons + packets + pieces typed into a count form, back to cartons.
export function PackingToCartons(parts: {
  cartons: number;
  packets: number;
  pieces: number;
}): number {
  return (
    parts.cartons +
    parts.packets / PACKETS_PER_CARTON +
    parts.pieces / PIECES_PER_CARTON
  );
}

// A quantity in the unit sales are entered in: packets when the mode is
// packets only ("45 pkt"), otherwise cartons with leftover packets
// ("1 crt · 15 pkt").
export function FormatSaleUnits(
  cartons: NumericInput,
  mode: SaleUnitMode,
): string {
  return mode === "PACKET"
    ? FormatPacking(cartons, "PACKET")
    : FormatPackingBreakdown(cartons);
}

// How much one sale was, from its own snapshot rather than today's mode,
// so a sale reads the same after the Admin switches units. Carton sales
// stay "3 crt" (even fractional ones); packet or mixed sales follow
// FormatSaleUnits.
export function FormatSaleQuantity(
  sale: { cartons: NumericInput; inputUnitName: string },
  mode: SaleUnitMode,
): string {
  return sale.inputUnitName === "PACKET"
    ? FormatSaleUnits(sale.cartons, mode)
    : FormatPacking(sale.cartons);
}
