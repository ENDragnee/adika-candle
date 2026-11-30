import { z } from "zod";
import { RAW_MATERIAL_KINDS } from "@/features/raw-materials/material-units";
import { STOCK_STATUSES } from "@/features/stock/stock-status";

// A product or material at or below its low-stock alert level (or out,
// or negative). Derived from live balances on every request — never
// stored — so an alert disappears the moment the stock is back.
export const StockAlertSchema = z.object({
  // "product-<id>" / "material-<id>" — the same ids as the Dashboard's
  // attention items.
  id: z.string(),
  subject: z.enum(["PRODUCT", "MATERIAL"]),
  subjectId: z.string(),
  name: z.string(),
  // Always one of ATTENTION_STOCK_STATUSES.
  status: z.enum(STOCK_STATUSES),
  // Null for products.
  materialKind: z.enum(RAW_MATERIAL_KINDS).nullable(),
  // Cartons for a product; the material's unit (kg, crt, pkt) otherwise.
  quantity: z.string(),
  threshold: z.string().nullable(),
  // When the item's stock last moved (ISO) — the alert's time in the
  // bell. Null if it never moved.
  at: z.string().nullable(),
});

export type StockAlertDTO = z.infer<typeof StockAlertSchema>;

export const StockAlertListSchema = z.array(StockAlertSchema);

// Holding any of these lets a user see stock alerts (products with
// stock:read, materials with either raw-material permission). The bell
// only asks for alerts when the user has one.
export const STOCK_ALERT_PERMISSIONS = [
  "stock:read",
  "raw-material:read",
  "raw-material:manage",
];
