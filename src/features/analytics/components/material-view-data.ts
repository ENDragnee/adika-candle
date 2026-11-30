// Shared derivations for the material views (Analytics → Production).
// Client-safe; reads the production report DTO only.

import {
  FormatMaterialQuantity,
  type RawMaterialKind,
} from "@/features/raw-materials/material-units";
import { FormatNumber } from "@/lib/format";
import { WAX_MATERIAL_NAME } from "@/lib/packing";
import type {
  MaterialProductionRowDTO,
  ProductionReportDTO,
} from "../validators/analytics.schema";
import { FoldSeries } from "./material-chart-math";

export const MATERIAL_VIEWS = [
  { value: "overview", label: "Overview" },
  { value: "usage", label: "Usage over time" },
  { value: "flow", label: "Material flow" },
  { value: "runway", label: "Stock runway" },
  { value: "cartons", label: "crt" },
  { value: "packets", label: "pkt" },
  { value: "wax", label: "Wax check" },
] as const;
export type MaterialView = (typeof MATERIAL_VIEWS)[number]["value"];

export function ParseMaterialView(value: string | null): MaterialView {
  return MATERIAL_VIEWS.some((view) => view.value === value)
    ? (value as MaterialView)
    : "overview";
}

// One color per measure, the same in every view: wax amber, crt blue,
// pkt aqua.
export const MEASURE_COLOR = {
  wax: "var(--color-chart-series-1)",
  crt: "var(--color-chart-series-2)",
  pkt: "var(--chart-series-3)",
} as const;

// Packet types in a stack: slots 1–6 in fixed order, by the packet's
// place in the report (name order), so a packet keeps its color however
// the totals rank. Past six, the smallest fold into "Other".
const PACKET_SLOTS = [1, 2, 3, 4, 5, 6].map(
  (slot) => `var(--chart-series-${slot})`,
);
export const OTHER_COLOR = "var(--color-muted-foreground)";
export const OTHER_KEY = "__other";

export function WaxRow(data: ProductionReportDTO) {
  return (
    data.materials.find(
      (row) =>
        row.materialName.toLowerCase() === WAX_MATERIAL_NAME.toLowerCase(),
    ) ?? null
  );
}

export function CartonRows(data: ProductionReportDTO) {
  return data.packaging.filter((row) => row.kind === "CARTON");
}

export function PacketRows(data: ProductionReportDTO) {
  return data.packaging.filter((row) => row.kind === "PACKET");
}

export const N = (value: string | null | undefined) =>
  value === null || value === undefined ? 0 : Number(value);

export const SumOf = <T>(rows: T[], pick: (row: T) => number) =>
  rows.reduce((sum, row) => sum + pick(row), 0);

// Totals over several rows of one kind (all packets, say) as one row.
export function CombineRows(rows: MaterialProductionRowDTO[]) {
  const closing = SumOf(rows, (row) => N(row.closingKg));
  const avg = SumOf(rows, (row) => N(row.avgDailyUse));
  return {
    opening: SumOf(rows, (row) => N(row.openingKg)),
    received: SumOf(rows, (row) => N(row.receivedKg)),
    used: SumOf(rows, (row) => N(row.consumedKg)),
    adjusted: SumOf(rows, (row) => N(row.adjustedKg)),
    closing,
    avgDailyUse: avg,
    daysLeft: avg > 0 ? Math.max(0, closing) / avg : null,
  };
}

export function FormatQuantity(kind: RawMaterialKind) {
  return (value: number) => FormatMaterialQuantity(value, kind);
}

export function FormatSignedQuantity(kind: RawMaterialKind) {
  return (value: number) =>
    FormatMaterialQuantity(value, kind, { signed: true });
}

// Rounded down, so the figure never reads past a status threshold
// ("6.9 days" stays critical; rounding would show "7 days").
export function FormatDays(days: number | null): string {
  if (days === null) return "Not used";
  if (days < 1) return days <= 0 ? "Out" : "< 1 day";
  const shown = days < 10 ? Math.floor(days * 10) / 10 : Math.floor(days);
  return `${FormatNumber(shown, 1)} ${shown === 1 ? "day" : "days"}`;
}

export interface PacketSeries {
  key: string;
  label: string;
  color: string;
  // Material ids drawn in this series (several for "Other").
  ids: string[];
}

// The stack series for "packets by type": every packet in the report,
// plus any packet that only shows up in the trend (deactivated since),
// colored by fixed slot; folded to six.
export function PacketSeriesFor(data: ProductionReportDTO): PacketSeries[] {
  const names = new Map<string, string>();
  for (const row of PacketRows(data))
    names.set(row.materialId, row.materialName);
  for (const point of data.trend) {
    for (const packet of point.packetsByMaterial) {
      if (!names.has(packet.materialId)) {
        names.set(packet.materialId, packet.name);
      }
    }
  }
  const totals = [...names.keys()].map((key) => ({
    key,
    total: SumOf(data.trend, (point) =>
      N(
        point.packetsByMaterial.find((packet) => packet.materialId === key)
          ?.quantity,
      ),
    ),
  }));
  const { kept, folded } = FoldSeries(totals, PACKET_SLOTS.length);
  const series: PacketSeries[] = kept.map((key, index) => ({
    key,
    label: names.get(key) ?? key,
    color: PACKET_SLOTS[index],
    ids: [key],
  }));
  if (folded.length > 0) {
    series.push({
      key: OTHER_KEY,
      label: `Other (${folded.length})`,
      color: OTHER_COLOR,
      ids: folded,
    });
  }
  return series;
}

// Per trend point: series key → packets used.
export function PacketStackValues(
  data: ProductionReportDTO,
  series: PacketSeries[],
): Record<string, number>[] {
  return data.trend.map((point) =>
    Object.fromEntries(
      series.map((item) => [
        item.key,
        SumOf(
          point.packetsByMaterial.filter((packet) =>
            item.ids.includes(packet.materialId),
          ),
          (packet) => N(packet.quantity),
        ),
      ]),
    ),
  );
}
