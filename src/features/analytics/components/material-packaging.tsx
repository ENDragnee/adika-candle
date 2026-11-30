"use client";

import { useState } from "react";
import { SegmentedControl } from "@/components/ui/segmented-control";
import { ToneColor } from "@/components/ui/tone-badge";
import { FormatMaterialQuantity } from "@/features/raw-materials/material-units";
import type { ProductionReportDTO } from "../validators/analytics.schema";
import { CalendarHeatmap } from "./calendar-heatmap";
import { ChartLegend, ChartPanel, type ChartTable } from "./chart-panel";
import { type RunwayStatus, RunwayStatusFor } from "./material-chart-math";
import {
  CartonRows,
  FormatDays,
  N,
  PacketRows,
  SumOf,
} from "./material-view-data";
import { RUNWAY_TONE } from "./runway-bar";
import { Treemap, type TreemapItem } from "./treemap";

// Text ink on each status fill, by its luminance: white on the dark
// fills, near-black on yellow and on the neutral tile.
const TILE_INK: Record<RunwayStatus, TreemapItem["ink"]> = {
  critical: "light",
  warning: "dark",
  good: "light",
  idle: "foreground",
};
const STATUS_LABEL: Record<RunwayStatus, string> = {
  critical: "Under 7 days left",
  warning: "Under 14 days left",
  good: "14+ days left",
  idle: "Not used",
};

type PackagingKind = "PACKET" | "CARTON";

const KIND_TEXT: Record<PackagingKind, string> = {
  PACKET: "pkt",
  CARTON: "crt",
};

// The crt and pkt views (Analytics → Production): which crt / pkt the
// sales used up, colored by how long each one's stock lasts, and a daily
// heatmap. Same layout for both, picked by `kind`.
export function MaterialPackaging({
  data,
  kind,
}: {
  data: ProductionReportDTO;
  kind: PackagingKind;
}) {
  const [heatUnit, setHeatUnit] = useState<PackagingKind>(kind);
  const text = KIND_TEXT[kind];
  const rows = kind === "PACKET" ? PacketRows(data) : CartonRows(data);
  const items: TreemapItem[] = rows
    .filter((row) => N(row.consumedKg) > 0)
    .map((row) => {
      const daysLeft = row.daysLeft === null ? null : N(row.daysLeft);
      const status = RunwayStatusFor(daysLeft);
      return {
        key: row.materialId,
        label: row.materialName,
        value: N(row.consumedKg),
        valueLabel: FormatMaterialQuantity(row.consumedKg, kind),
        detail: daysLeft === null ? "Not used" : `${FormatDays(daysLeft)} left`,
        color:
          status === "idle"
            ? "var(--color-muted)"
            : ToneColor(RUNWAY_TONE[status]),
        ink: TILE_INK[status],
      };
    });
  const totalUsed = SumOf(items, (item) => item.value);
  const top = [...items].sort((a, b) => b.value - a.value)[0];

  const treemapTable: ChartTable = {
    columns: [
      { key: "material", header: text },
      { key: "used", header: "Used", numeric: true },
      { key: "share", header: "Share", numeric: true },
      { key: "days", header: "Days left", numeric: true },
    ],
    rows: rows.map((row) => ({
      key: row.materialId,
      cells: {
        material: row.materialName,
        used: FormatMaterialQuantity(row.consumedKg, kind),
        share:
          totalUsed > 0
            ? `${Math.round((N(row.consumedKg) / totalUsed) * 100)}%`
            : "—",
        days: FormatDays(row.daysLeft === null ? null : N(row.daysLeft)),
      },
    })),
  };

  const days = data.daily.map((day) => ({
    dateKey: day.dateKey,
    label: day.label,
    value: N(heatUnit === "PACKET" ? day.packetsUsed : day.cartonsUsed),
  }));
  const busiest = [...days].sort((a, b) => b.value - a.value)[0];
  const activeDays = days.filter((day) => day.value > 0).length;
  const Format = (value: number) => FormatMaterialQuantity(value, heatUnit);

  return (
    <div className="flex flex-col gap-8">
      <ChartPanel
        title={`${text} used, by ${text}`}
        description={`Tile size = ${text} used this period; color = how long that ${text}'s stock lasts.`}
        summary={
          top
            ? `${FormatMaterialQuantity(totalUsed, kind)} used across ${items.length} ${text}; ${top.label} took the most (${top.valueLabel}, ${Math.round((top.value / totalUsed) * 100)}%).`
            : `No ${text} used this period.`
        }
        table={treemapTable}
      >
        <div className="flex flex-col gap-2">
          <ChartLegend
            items={(["critical", "warning", "good"] as const).map((status) => ({
              key: status,
              label: STATUS_LABEL[status],
              color: ToneColor(RUNWAY_TONE[status]),
            }))}
          />
          <Treemap items={items} />
        </div>
      </ChartPanel>

      <ChartPanel
        title="Daily use"
        description="One square per day, darker = more used by sales."
        actions={
          <SegmentedControl
            name="heat-unit"
            legend="Show daily use of"
            value={heatUnit}
            onChange={setHeatUnit}
            options={[
              { value: kind, label: text },
              {
                value: kind === "PACKET" ? "CARTON" : "PACKET",
                label: kind === "PACKET" ? "crt" : "pkt",
              },
            ]}
          />
        }
        summary={
          busiest && busiest.value > 0
            ? `Used on ${activeDays} of ${days.length} days; the busiest was ${busiest.label} (${Format(busiest.value)}).`
            : `None used in these ${days.length} days.`
        }
        table={{
          columns: [
            { key: "day", header: "Day" },
            { key: "used", header: "Used", numeric: true },
          ],
          rows: [...days].reverse().map((day) => ({
            key: day.dateKey,
            cells: { day: day.label, used: Format(day.value) },
          })),
        }}
      >
        <CalendarHeatmap days={days} format={Format} />
      </ChartPanel>
    </div>
  );
}
