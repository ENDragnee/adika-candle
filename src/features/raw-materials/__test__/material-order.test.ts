import { describe, expect, it } from "vitest";
import { PackagingProductName, SortMaterials } from "../material-order";
import type { RawMaterialKind } from "../material-units";

describe("PackagingProductName", () => {
  it("strips the crt and pkt suffix", () => {
    expect(PackagingProductName("Marel crt")).toBe("Marel");
    expect(PackagingProductName("Plus PKT")).toBe("Plus");
    expect(PackagingProductName("Wax")).toBe("Wax");
  });
});

describe("SortMaterials", () => {
  it("lists general, then crt, then pkt, each in the product order", () => {
    const rows: { name: string; kind: RawMaterialKind }[] = [
      { name: "Ashu pkt", kind: "PACKET" },
      { name: "Big crt", kind: "CARTON" },
      { name: "Wax", kind: "GENERAL" },
      { name: "Marel pkt", kind: "PACKET" },
      { name: "Extra crt", kind: "CARTON" },
      { name: "Plus crt", kind: "CARTON" },
      { name: "Kir (yarn)", kind: "GENERAL" },
      { name: "Marel crt", kind: "CARTON" },
      { name: "Color pkt", kind: "PACKET" },
    ];
    expect(SortMaterials(rows).map((row) => row.name)).toEqual([
      "Kir (yarn)",
      "Wax",
      "Marel crt",
      "Plus crt",
      "Big crt",
      "Extra crt",
      "Marel pkt",
      "Color pkt",
      "Ashu pkt",
    ]);
  });
});
