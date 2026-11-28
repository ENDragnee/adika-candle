import { ClassifyStock, type StockStatus } from "@/features/stock/stock-status";

// A material's stock status, by the same rule as finished goods
// (ClassifyStock): its balance against its low-stock alert level, both in
// the material's own unit (kg, crt or pkt). Client-safe.
type NumericInput = string | number;

export function ClassifyMaterial(
  quantity: NumericInput,
  threshold: NumericInput | null,
): StockStatus {
  return ClassifyStock(
    Number(quantity),
    threshold === null ? null : Number(threshold),
  );
}
