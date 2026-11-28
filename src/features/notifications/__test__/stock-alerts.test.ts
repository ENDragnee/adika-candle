import { describe, expect, it, vi } from "vitest";

vi.mock("@/lib/prisma", () => ({ prisma: {} }));

import { ClassifyMaterial } from "@/features/raw-materials/material-status";
import type { MaterialHealthRow } from "@/features/raw-materials/server/material-health";
import { BuildStockAlerts, type ProductStockRow } from "../server/stock-alerts";

function Product(
  name: string,
  quantityCartons: number,
  thresholdCartons: number | null = 2,
): ProductStockRow {
  return {
    productId: name,
    productName: name,
    quantityCartons,
    thresholdCartons,
  };
}

function Material(
  name: string,
  kind: MaterialHealthRow["kind"],
  quantity: number,
  threshold: number | null,
): MaterialHealthRow {
  return {
    materialId: name,
    materialName: name,
    kind,
    quantity: String(quantity),
    threshold: threshold === null ? null : String(threshold),
    status: ClassifyMaterial(quantity, threshold),
  };
}

describe("BuildStockAlerts", () => {
  it("raises an alert below the level, not at or above it", () => {
    const alerts = BuildStockAlerts(
      [Product("Marel", 1.5), Product("Plus", 2), Product("Color", 5)],
      [Material("Wax", "GENERAL", 9.5, 10), Material("crt", "CARTON", 20, 20)],
    );
    expect(alerts.map((alert) => [alert.name, alert.status])).toEqual([
      ["Marel", "LOW"],
      ["Wax", "LOW"],
    ]);
  });

  it("orders by urgency, then name", () => {
    const alerts = BuildStockAlerts(
      [Product("Small", 1.5), Product("Big", 0), Product("Ashu", -1)],
      [Material("Marel pkt", "PACKET", 20, 60)],
    );
    expect(alerts.map((alert) => [alert.name, alert.status])).toEqual([
      ["Ashu", "NEGATIVE"],
      ["Big", "OUT_OF_STOCK"],
      ["Marel pkt", "CRITICAL"],
      ["Small", "LOW"],
    ]);
  });

  it("alerts an empty item even without an alert level", () => {
    const alerts = BuildStockAlerts(
      [Product("Medium", 3, null), Product("Big", 0, null)],
      [Material("Kir (yarn)", "GENERAL", 0, null)],
    );
    expect(alerts.map((alert) => alert.name)).toEqual(["Big", "Kir (yarn)"]);
  });

  it("carries the unit kind and ids the client links with", () => {
    const [alert] = BuildStockAlerts([], [Material("crt", "CARTON", 5, 20)]);
    expect(alert).toEqual({
      id: "material-crt",
      subject: "MATERIAL",
      subjectId: "crt",
      name: "crt",
      status: "CRITICAL",
      materialKind: "CARTON",
      quantity: "5",
      threshold: "20",
    });
  });
});
