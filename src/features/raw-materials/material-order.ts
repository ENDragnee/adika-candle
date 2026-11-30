import { CompareProductNames } from "@/features/products/product-order";
import { RAW_MATERIAL_KINDS, type RawMaterialKind } from "./material-units";

// Default material order (docs/DECISIONS.md, "Default product order"):
// general materials, then cartons, then packets. Within a kind, packaging
// follows the product order — "Marel crt" sorts as Marel, so cartons and
// packets read Marel, Plus, Color, Small, Medium, Big, Ashu — and the rest
// by name. Client-safe.
const PACKAGING_SUFFIX = /\s+(crt|pkt)$/i;

const KIND_RANK = new Map<RawMaterialKind, number>(
  RAW_MATERIAL_KINDS.map((kind, index) => [kind, index]),
);

// "Marel crt" → "Marel"; any other name unchanged.
export function PackagingProductName(name: string): string {
  return name.trim().replace(PACKAGING_SUFFIX, "");
}

export function CompareMaterials(
  a: { name: string; kind: RawMaterialKind },
  b: { name: string; kind: RawMaterialKind },
): number {
  return (
    (KIND_RANK.get(a.kind) ?? 0) - (KIND_RANK.get(b.kind) ?? 0) ||
    CompareProductNames(
      PackagingProductName(a.name),
      PackagingProductName(b.name),
    ) ||
    a.name.localeCompare(b.name)
  );
}

export function SortMaterials<
  T extends { name: string; kind: RawMaterialKind },
>(items: T[]): T[] {
  return [...items].sort(CompareMaterials);
}
