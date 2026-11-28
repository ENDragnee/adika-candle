"use client";

import { Card, CardContent } from "@/components/ui/card";
import { FormatMaterialQuantity } from "@/features/raw-materials/material-units";
import {
  FormatPacking,
  KG_PER_CARTON,
  PACKETS_PER_CARTON,
  type PackingUnit,
} from "@/lib/packing";
import type {
  MaterialProductionRowDTO,
  ProductionReportDTO,
} from "../validators/analytics.schema";
import { ChartLegend, ChartPanel, type ChartTable } from "./chart-panel";
import { FlowDiagram } from "./flow-diagram";
import { WaterfallSteps } from "./material-chart-math";
import {
  CartonRows,
  FormatQuantity,
  FormatSignedQuantity,
  MEASURE_COLOR,
  N,
  PacketRows,
  SumOf,
  WaxRow,
} from "./material-view-data";
import { WATERFALL_COLORS, WaterfallChart } from "./waterfall-chart";

function StepsFor(row: MaterialProductionRowDTO) {
  return WaterfallSteps({
    opening: N(row.openingKg),
    received: N(row.receivedKg),
    used: N(row.consumedKg),
    adjusted: N(row.adjustedKg),
    closing: N(row.closingKg),
  });
}

export function MaterialFlow({
  data,
  unit,
}: {
  data: ProductionReportDTO;
  unit: PackingUnit;
}) {
  const rows = [...data.materials, ...data.packaging];

  const waterfallTable: ChartTable = {
    columns: [
      { key: "material", header: "Material" },
      { key: "opening", header: "Opening", numeric: true },
      { key: "received", header: "Received", numeric: true },
      { key: "used", header: "Used", numeric: true },
      { key: "count", header: "Count corrections", numeric: true },
      { key: "closing", header: "Closing", numeric: true },
    ],
    rows: rows.map((row) => {
      const Format = FormatQuantity(row.kind);
      return {
        key: row.materialId,
        cells: {
          material: row.materialName,
          opening: Format(N(row.openingKg)),
          received: Format(N(row.receivedKg)),
          used: Format(N(row.consumedKg)),
          count: FormatSignedQuantity(row.kind)(N(row.adjustedKg)),
          closing: Format(N(row.closingKg)),
        },
      };
    }),
  };
  const biggestDrop = [...rows].sort(
    (a, b) => N(b.consumedKg) - N(a.consumedKg),
  )[0];

  // Flow: everything in carton equivalents so bands compare — wax at
  // the kg per carton this period's production took (7 if nothing was
  // produced), 30 pkt per crt.
  const wax = WaxRow(data);
  const cartons = CartonRows(data);
  const packets = PacketRows(data);
  const waxUsed = N(wax?.consumedKg);
  const crtUsed = SumOf(cartons, (row) => N(row.consumedKg));
  const pktUsed = SumOf(packets, (row) => N(row.consumedKg));
  const produced = SumOf(data.products, (row) => N(row.producedCartons));
  const sold = SumOf(data.products, (row) => N(row.soldCartons));
  const expectedKg = N(data.waxCheck?.expectedKg);
  const kgPerCarton =
    produced > 0 && expectedKg > 0
      ? expectedKg / produced
      : KG_PER_CARTON.NORMAL;
  const flowNodes = [
    {
      key: "wax",
      label: "Wax",
      valueLabel: FormatMaterialQuantity(waxUsed, "GENERAL"),
      color: MEASURE_COLOR.wax,
    },
    {
      key: "crt",
      label: "Cartons",
      valueLabel: FormatMaterialQuantity(crtUsed, "CARTON"),
      color: MEASURE_COLOR.crt,
    },
    {
      key: "pkt",
      label: "Packets",
      valueLabel: FormatMaterialQuantity(pktUsed, "PACKET"),
      color: MEASURE_COLOR.pkt,
    },
    {
      key: "produced",
      label: "Produced",
      valueLabel: FormatPacking(produced, unit),
      color: "var(--color-chart-2)",
    },
    {
      key: "sold",
      label: "Sold",
      valueLabel: FormatPacking(sold, unit),
      color: "var(--color-chart-2)",
    },
  ];
  const flowLinks = [
    {
      source: "wax",
      target: "produced",
      value: waxUsed / kgPerCarton,
      valueLabel: FormatMaterialQuantity(waxUsed, "GENERAL"),
    },
    {
      source: "crt",
      target: "sold",
      value: crtUsed,
      valueLabel: FormatMaterialQuantity(crtUsed, "CARTON"),
    },
    {
      source: "pkt",
      target: "sold",
      value: pktUsed / PACKETS_PER_CARTON,
      valueLabel: FormatMaterialQuantity(pktUsed, "PACKET"),
    },
  ];
  const flowTable: ChartTable = {
    columns: [
      { key: "from", header: "From" },
      { key: "to", header: "Into" },
      { key: "amount", header: "Amount", numeric: true },
      { key: "equivalent", header: "Carton equivalent", numeric: true },
    ],
    rows: flowLinks.map((link) => ({
      key: `${link.source}-${link.target}`,
      cells: {
        from: flowNodes.find((node) => node.key === link.source)?.label,
        to: flowNodes.find((node) => node.key === link.target)?.label,
        amount: link.valueLabel,
        equivalent: FormatMaterialQuantity(link.value, "CARTON"),
      },
    })),
  };

  return (
    <div className="flex flex-col gap-8">
      <ChartPanel
        title="Opening to closing"
        description="Per material: Opening + Received − Used ± Count = Closing."
        summary={
          biggestDrop && N(biggestDrop.consumedKg) > 0
            ? `${rows.length} materials. The most used was ${biggestDrop.materialName}: ${FormatQuantity(biggestDrop.kind)(N(biggestDrop.consumedKg))} this period.`
            : `${rows.length} materials; nothing was used this period.`
        }
        table={waterfallTable}
      >
        <div className="flex flex-col gap-3">
          <ChartLegend
            items={[
              {
                key: "total",
                label: "Opening / closing",
                color: WATERFALL_COLORS.total,
              },
              {
                key: "up",
                label: "In (received, count up)",
                color: WATERFALL_COLORS.up,
              },
              {
                key: "down",
                label: "Out (used, count down)",
                color: WATERFALL_COLORS.down,
              },
            ]}
          />
          {rows.length === 0 ? (
            <p className="text-sm text-muted-foreground">No materials yet.</p>
          ) : (
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-3">
              {rows.map((row) => (
                <Card key={row.materialId} size="sm">
                  <CardContent className="flex flex-col gap-2">
                    <span className="text-sm font-medium">
                      {row.materialName}
                    </span>
                    <WaterfallChart
                      steps={StepsFor(row)}
                      format={FormatQuantity(row.kind)}
                      signedFormat={FormatSignedQuantity(row.kind)}
                    />
                  </CardContent>
                </Card>
              ))}
            </div>
          )}
        </div>
      </ChartPanel>

      <ChartPanel
        title="Where materials went"
        description="Wax into cartons produced; cartons and packets into sales. Band widths are in carton equivalents (the wax per carton this period took, 30 pkt per crt)."
        summary={`${FormatMaterialQuantity(waxUsed, "GENERAL")} of wax went into ${FormatPacking(produced, unit)} produced; ${FormatMaterialQuantity(crtUsed, "CARTON")} and ${FormatMaterialQuantity(pktUsed, "PACKET")} went out with ${FormatPacking(sold, unit)} sold.`}
        table={flowTable}
      >
        <FlowDiagram nodes={flowNodes} links={flowLinks} />
      </ChartPanel>
    </div>
  );
}
