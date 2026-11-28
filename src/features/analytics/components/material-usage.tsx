"use client";

import { useState } from "react";
import { SegmentedControl } from "@/components/ui/segmented-control";
import { FormatMaterialQuantity } from "@/features/raw-materials/material-units";
import { FormatNumber } from "@/lib/format";
import type { ProductionReportDTO } from "../validators/analytics.schema";
import { ChartPanel, type ChartTable } from "./chart-panel";
import {
  MEASURE_COLOR,
  N,
  PacketSeriesFor,
  PacketStackValues,
} from "./material-view-data";
import { type SmallMultiplePanel, SmallMultiples } from "./small-multiples";

type PacketMode = "total" | "type";

const Axis = (value: number) => FormatNumber(value, 0);

export function MaterialUsage({ data }: { data: ProductionReportDTO }) {
  const [packetMode, setPacketMode] = useState<PacketMode>("total");
  const points = data.trend.map((point) => ({
    key: point.periodKey,
    label: point.periodLabel,
  }));
  const wax = data.trend.map((point) => N(point.waxUsedKg));
  const crt = data.trend.map((point) => N(point.cartonsUsed));
  const pkt = data.trend.map((point) => N(point.packetsUsed));
  const packetSeries = PacketSeriesFor(data);
  const packetValues = PacketStackValues(data, packetSeries);
  const byType = packetMode === "type" && packetSeries.length > 0;

  const Total = (values: number[]) => values.reduce((a, b) => a + b, 0);
  const panels: SmallMultiplePanel[] = [
    {
      key: "wax",
      title: "Wax",
      color: MEASURE_COLOR.wax,
      values: wax,
      format: (value) => FormatMaterialQuantity(value, "GENERAL"),
      axisFormat: Axis,
      idleReadout: FormatMaterialQuantity(Total(wax), "GENERAL"),
    },
    {
      key: "crt",
      title: "Cartons",
      color: MEASURE_COLOR.crt,
      values: crt,
      format: (value) => FormatMaterialQuantity(value, "CARTON"),
      axisFormat: Axis,
      idleReadout: FormatMaterialQuantity(Total(crt), "CARTON"),
    },
    {
      key: "pkt",
      title: "Packets",
      color: MEASURE_COLOR.pkt,
      values: pkt,
      format: (value) => FormatMaterialQuantity(value, "PACKET"),
      axisFormat: Axis,
      idleReadout: FormatMaterialQuantity(Total(pkt), "PACKET"),
      stack: byType
        ? { series: packetSeries, values: packetValues }
        : undefined,
      action: (
        <SegmentedControl
          name="packet-mode"
          legend="Show packets as"
          value={packetMode}
          onChange={setPacketMode}
          options={[
            { value: "total", label: "Total" },
            { value: "type", label: "By packet" },
          ]}
        />
      ),
    },
  ];

  const busiestIndex = pkt.reduce(
    (best, value, index) => (value > pkt[best] ? index : best),
    0,
  );
  const summary =
    points.length === 0
      ? "No periods to show."
      : `Over ${points.length} periods: ${FormatMaterialQuantity(Total(wax), "GENERAL")} of wax, ${FormatMaterialQuantity(Total(crt), "CARTON")} and ${FormatMaterialQuantity(Total(pkt), "PACKET")} used.${
          Total(pkt) > 0
            ? ` Most packets went in ${points[busiestIndex].label} (${FormatMaterialQuantity(pkt[busiestIndex], "PACKET")}).`
            : ""
        }`;

  const table: ChartTable = {
    columns: [
      { key: "period", header: "Period" },
      { key: "wax", header: "Wax", numeric: true },
      { key: "crt", header: "Cartons", numeric: true },
      { key: "pkt", header: "Packets", numeric: true },
      ...(byType
        ? packetSeries.map((series) => ({
            key: series.key,
            header: series.label,
            numeric: true,
          }))
        : []),
    ],
    rows: data.trend.map((point, index) => ({
      key: point.periodKey,
      cells: {
        period: point.periodLabel,
        wax: FormatMaterialQuantity(wax[index], "GENERAL"),
        crt: FormatMaterialQuantity(crt[index], "CARTON"),
        pkt: FormatMaterialQuantity(pkt[index], "PACKET"),
        ...Object.fromEntries(
          packetSeries.map((series) => [
            series.key,
            FormatMaterialQuantity(
              packetValues[index]?.[series.key] ?? 0,
              "PACKET",
            ),
          ]),
        ),
      },
    })),
  };

  return (
    <ChartPanel
      title="Usage over time"
      description="Wax used in production; cartons and packets used by sales (net of voids). Each measure on its own scale, one shared time axis."
      summary={summary}
      table={table}
    >
      <SmallMultiples points={points} panels={panels} />
    </ChartPanel>
  );
}
