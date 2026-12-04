import { z } from "zod";
import type {
  RawMaterial,
  RawMaterialBalance,
  RawMaterialLedgerEntry,
} from "@/generated/prisma/client";
import { ListQuerySchema } from "@/lib/list-query";
import { ReceivedDateSchema } from "@/lib/received-date";
import { RAW_MATERIAL_KINDS } from "../material-units";

export const RawMaterialKindSchema = z.enum(RAW_MATERIAL_KINDS);

// Products shipped in a carton or sold in a packet (empty for general
// materials).
const UsedBySchema = z.array(z.object({ id: z.string(), name: z.string() }));

export const RawMaterialSchema = z.object({
  id: z.string(),
  name: z.string(),
  isActive: z.boolean(),
  // GENERAL is counted in kg, CARTON in crt, PACKET in pkt — see
  // ../material-units.ts.
  kind: RawMaterialKindSchema,
  // Low-stock alert level in the material's unit. Null = no alert.
  lowStockThreshold: z.string().nullable(),
  usedBy: UsedBySchema,
  createdAt: z.iso.datetime(),
  updatedAt: z.iso.datetime(),
});

export type RawMaterialDTO = z.infer<typeof RawMaterialSchema>;

export const RawMaterialListResponseSchema = z.array(RawMaterialSchema);

export const RAW_MATERIAL_KIND_FILTERS = [
  "ALL",
  ...RAW_MATERIAL_KINDS,
] as const;

export const RawMaterialListQuerySchema = z.object({
  kind: z.enum(RAW_MATERIAL_KIND_FILTERS).default("ALL"),
});

// A low-stock alert level in the material's unit; null clears it.
const AlertLevelSchema = z.union([
  z.coerce.number().positive().finite(),
  z.null(),
]);

// The catalog only makes general materials (Wax, Kir…). Cartons and
// packets are made with their product.
export const CreateRawMaterialInputSchema = z.object({
  name: z.string().trim().min(1, "Name is required").max(120),
  // Omitted = the default for general materials (10 kg); null = no alert.
  lowStockThreshold: AlertLevelSchema.optional(),
});

export type CreateRawMaterialInput = z.infer<
  typeof CreateRawMaterialInputSchema
>;

export const UpdateRawMaterialInputSchema = z.object({
  name: z.string().trim().min(1, "Name is required").max(120).optional(),
  isActive: z.boolean().optional(),
  // Explicit null clears the alert; omitted leaves it unchanged. Whole
  // numbers only for packaging (checked in the route, which knows the kind).
  lowStockThreshold: AlertLevelSchema.optional(),
});

export type UpdateRawMaterialInput = z.infer<
  typeof UpdateRawMaterialInputSchema
>;

// Every material query that builds a DTO includes this, for `usedBy`.
export const MATERIAL_USED_BY_INCLUDE = {
  packetProducts: {
    select: { id: true, name: true },
    orderBy: { name: "asc" },
  },
  cartonProducts: {
    select: { id: true, name: true },
    orderBy: { name: "asc" },
  },
} as const;

type WithUsedBy = {
  kind: RawMaterial["kind"];
  packetProducts: { id: string; name: string }[];
  cartonProducts: { id: string; name: string }[];
};

// A material is only ever one kind, so only one of the two lists applies.
function UsedBy(material: WithUsedBy) {
  return material.kind === "CARTON"
    ? material.cartonProducts
    : material.packetProducts;
}

export function ToRawMaterialDTO(
  material: RawMaterial & WithUsedBy,
): RawMaterialDTO {
  return {
    id: material.id,
    name: material.name,
    isActive: material.isActive,
    kind: material.kind,
    lowStockThreshold: material.lowStockThreshold?.toString() ?? null,
    usedBy: UsedBy(material),
    createdAt: material.createdAt.toISOString(),
    updatedAt: material.updatedAt.toISOString(),
  };
}

export const RawMaterialBalanceSchema = z.object({
  materialId: z.string(),
  materialName: z.string(),
  kind: RawMaterialKindSchema,
  usedBy: UsedBySchema,
  // In the material's unit: kg, or pieces for packaging.
  quantityKg: z.string(),
  // Low-stock alert level, same unit. Null = no alert.
  lowStockThreshold: z.string().nullable(),
  // null means this material has never had a balance row created — i.e. no
  // activity has ever been recorded for it.
  updatedAt: z.iso.datetime().nullable(),
  // The latest day a delivery came in (EffectiveDate of its RECEIVED
  // entries), or null if none has. Unlike updatedAt, backdating moves it.
  lastReceivedAt: z.iso.datetime().nullable(),
  // Packaging only: the latest day it went out with a live sale
  // (EffectiveDate of its SALE_USE entries). Null for general materials
  // and packaging never sold.
  lastSoldAt: z.iso.datetime().nullable(),
});

export type RawMaterialBalanceDTO = z.infer<typeof RawMaterialBalanceSchema>;

export const RawMaterialBalanceListResponseSchema = z.array(
  RawMaterialBalanceSchema,
);

export const MATERIAL_SORT_KEYS = ["default", "name", "quantity"] as const;

export const RawMaterialBalanceQuerySchema = ListQuerySchema(
  MATERIAL_SORT_KEYS,
  "default",
).extend({
  materialId: z.string().optional(),
  kind: RawMaterialKindSchema.optional(),
});

export type RawMaterialBalanceQuery = z.input<
  typeof RawMaterialBalanceQuerySchema
>;

type RawMaterialWithBalance = RawMaterial &
  WithUsedBy & {
    balance: RawMaterialBalance | null;
  };

export function ToRawMaterialBalanceDTO(
  material: RawMaterialWithBalance,
  lastReceivedAt: Date | null = null,
  lastSoldAt: Date | null = null,
): RawMaterialBalanceDTO {
  return {
    materialId: material.id,
    materialName: material.name,
    kind: material.kind,
    usedBy: UsedBy(material),
    quantityKg: (material.balance?.quantityKg ?? 0).toString(),
    lowStockThreshold: material.lowStockThreshold?.toString() ?? null,
    updatedAt: material.balance?.updatedAt.toISOString() ?? null,
    lastReceivedAt: lastReceivedAt?.toISOString() ?? null,
    lastSoldAt: lastSoldAt?.toISOString() ?? null,
  };
}

export const RawMaterialEntryTypeSchema = z.enum([
  "RECEIVED",
  "CONSUMED",
  "ADJUSTMENT",
  "SALE_USE",
  "SALE_VOID",
  "SALE_RESTORE",
]);

export const RawMaterialLedgerEntrySchema = z.object({
  id: z.string(),
  materialId: z.string(),
  type: RawMaterialEntryTypeSchema,
  quantityKg: z.string(),
  balanceAfterKg: z.string(),
  note: z.string().nullable(),
  // The sale behind a SALE_USE/SALE_VOID/SALE_RESTORE entry.
  saleId: z.string().nullable(),
  saleReferenceCode: z.string().nullable(),
  createdById: z.string(),
  createdByName: z.string().nullable(),
  createdAt: z.iso.datetime(),
  // RECEIVED, and wax CONSUMED by accepted stock: the day it actually
  // happened. Null = it happened at createdAt.
  receivedAt: z.iso.datetime().nullable(),
  // SALE_USE: the day the sale was made (Sale.soldAt). Null otherwise.
  soldAt: z.iso.datetime().nullable(),
  // Set once a Manager corrected a mistyped quantity (a delivery, or the
  // wax used by corrected stock): what was first entered, when and why.
  originalQuantityKg: z.string().nullable(),
  correctedAt: z.iso.datetime().nullable(),
  correctionReason: z.string().nullable(),
});

export type RawMaterialLedgerEntryDTO = z.infer<
  typeof RawMaterialLedgerEntrySchema
>;

export const RawMaterialLedgerEntryListResponseSchema = z.array(
  RawMaterialLedgerEntrySchema,
);

// A RECEIVED entry with its material, for the recent-receipts list.
export const MaterialReceiptSchema = RawMaterialLedgerEntrySchema.extend({
  materialName: z.string(),
  kind: RawMaterialKindSchema,
});

export type MaterialReceiptDTO = z.infer<typeof MaterialReceiptSchema>;

export function ToRawMaterialLedgerEntryDTO(
  entry: RawMaterialLedgerEntry & {
    sale?: { referenceCode: string } | null;
  },
  createdByName: string | null = null,
): RawMaterialLedgerEntryDTO {
  return {
    id: entry.id,
    materialId: entry.materialId,
    type: entry.type,
    quantityKg: entry.quantityKg.toString(),
    balanceAfterKg: entry.balanceAfterKg.toString(),
    note: entry.note,
    saleId: entry.saleId,
    saleReferenceCode: entry.sale?.referenceCode ?? null,
    createdById: entry.createdById,
    createdByName,
    createdAt: entry.createdAt.toISOString(),
    receivedAt: entry.receivedAt?.toISOString() ?? null,
    soldAt: entry.soldAt?.toISOString() ?? null,
    originalQuantityKg: entry.originalQuantityKg?.toString() ?? null,
    correctedAt: entry.correctedAt?.toISOString() ?? null,
    correctionReason: entry.correctionReason,
  };
}

// RECEIVED only — consumption follows from accepted production
// (ConsumeWaxForProduction) and sales (UsePackagingForSale), never typed
// in. Corrections (ADJUSTMENT) go through the separate stock-count
// endpoint (POST /api/v1/raw-materials/[id]/count, Epic 21), which needs
// the stricter stock:adjust permission. quantityKg is in the material's
// unit (kg, or whole pieces for packaging — checked server-side).
export const RecordMaterialActivityInputSchema = z.discriminatedUnion("type", [
  z.object({
    type: z.literal("RECEIVED"),
    quantityKg: z.coerce.number().positive().finite(),
    note: z.string().trim().max(500).optional(),
    // The day it arrived; today when omitted (src/lib/received-date.ts).
    receivedDate: ReceivedDateSchema.optional(),
  }),
]);

export type RecordMaterialActivityInput = z.infer<
  typeof RecordMaterialActivityInputSchema
>;
