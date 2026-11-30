"use client";

import { CaretLeftIcon, CaretRightIcon } from "@phosphor-icons/react";
import { usePathname, useSearchParams } from "next/navigation";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import {
  DataTable,
  type DataTableColumn,
  TableSkeleton,
} from "@/components/ui/data-table";
import { DateRangeFilter } from "@/components/ui/date-range-filter";
import { ExportMenu } from "@/components/ui/export-menu";
import { usePackingUnit } from "@/components/ui/packing-unit-toggle";
import { Section } from "@/components/ui/section";
import { SegmentedControl } from "@/components/ui/segmented-control";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  FormatMaterialQuantity,
  MATERIAL_KIND_META,
} from "@/features/raw-materials/material-units";
import { type DateRangeValue, ResolveDateRange } from "@/lib/date-range";
import type { ExportColumn } from "@/lib/export/export-column";
import { FormatKg } from "@/lib/format";
import {
  CARTON_SIZE_META,
  FormatPacking,
  type PackingUnit,
} from "@/lib/packing";
import { useProductionReport } from "../hooks/use-analytics";
import type {
  MaterialProductionRowDTO,
  ProductProductionRowDTO,
  ReportGranularity,
} from "../validators/analytics.schema";
import { MaterialFlow } from "./material-flow";
import { MaterialOverview } from "./material-overview";
import { MaterialPackaging } from "./material-packaging";
import { MaterialRunway } from "./material-runway";
import { MaterialUsage } from "./material-usage";
import {
  MATERIAL_VIEWS,
  type MaterialView,
  ParseMaterialView,
} from "./material-view-data";
import { MaterialViewSkeleton } from "./material-view-skeleton";
import { WaxCheckChart } from "./wax-check-chart";

const GRANULARITY_OPTIONS: {
  value: ReportGranularity | "CUSTOM";
  label: string;
}[] = [
  { value: "DAY", label: "Daily" },
  { value: "WEEK", label: "Weekly" },
  { value: "MONTH", label: "Monthly" },
  { value: "CUSTOM", label: "Custom range" },
];

const CURRENT_LABEL: Record<ReportGranularity, string> = {
  DAY: "Today",
  WEEK: "This week",
  MONTH: "This month",
};

function AdjustedCell({
  value,
  format,
}: {
  value: string;
  format: (value: string) => string;
}) {
  return Number(value) === 0 ? (
    <span className="text-muted-foreground">—</span>
  ) : (
    <span className="font-medium">{format(value)}</span>
  );
}

function BuildMaterialColumns(
  showAdjusted: boolean,
): DataTableColumn<MaterialProductionRowDTO>[] {
  return [
    { key: "name", header: "Material", cell: (row) => row.materialName },
    {
      key: "opening",
      header: "Opening",
      cell: (row) => FormatMaterialQuantity(row.openingKg, row.kind),
      className: "text-right tabular-nums",
    },
    {
      key: "received",
      header: "Received",
      cell: (row) => FormatMaterialQuantity(row.receivedKg, row.kind),
      className: "text-right tabular-nums",
    },
    {
      key: "consumption",
      header: "Used",
      cell: (row) => FormatMaterialQuantity(row.consumedKg, row.kind),
      className: "text-right tabular-nums",
    },
    ...(showAdjusted
      ? [
          {
            key: "adjusted",
            header: "Count corrections",
            cell: (row: MaterialProductionRowDTO) => (
              <AdjustedCell
                value={row.adjustedKg}
                format={(value) =>
                  FormatMaterialQuantity(value, row.kind, { signed: true })
                }
              />
            ),
            className: "text-right tabular-nums",
          },
        ]
      : []),
    {
      key: "closing",
      header: "Closing",
      cell: (row) => FormatMaterialQuantity(row.closingKg, row.kind),
      className: "text-right font-medium tabular-nums",
    },
  ];
}

function BuildProductColumns(
  showAdjusted: boolean,
  unit: PackingUnit,
): DataTableColumn<ProductProductionRowDTO>[] {
  const Format = (cartons: string) => FormatPacking(cartons, unit);
  return [
    {
      key: "name",
      header: "Product",
      cell: (row) => (
        <span>
          {row.productName}{" "}
          <span className="text-muted-foreground">
            {CARTON_SIZE_META[row.cartonSize].label}
          </span>
        </span>
      ),
    },
    {
      key: "opening",
      header: "Opening",
      cell: (row) => Format(row.openingCartons),
      className: "text-right tabular-nums",
    },
    {
      key: "received",
      header: "Produced",
      cell: (row) => Format(row.producedCartons),
      className: "text-right tabular-nums",
    },
    {
      key: "consumption",
      header: "Sold",
      cell: (row) => Format(row.soldCartons),
      className: "text-right tabular-nums",
    },
    ...(showAdjusted
      ? [
          {
            key: "adjusted",
            header: "Count corrections",
            cell: (row: ProductProductionRowDTO) => (
              <AdjustedCell
                value={row.adjustedCartons}
                format={(value) => FormatPacking(value, unit, { signed: true })}
              />
            ),
            className: "text-right tabular-nums",
          },
        ]
      : []),
    {
      key: "closing",
      header: "Closing",
      cell: (row) => Format(row.closingCartons),
      className: "text-right font-medium tabular-nums",
    },
    {
      key: "wax",
      header: "Wax used",
      cell: (row) => (Number(row.waxKg) === 0 ? "—" : FormatKg(row.waxKg)),
      className: "text-right tabular-nums text-muted-foreground",
    },
  ];
}

const materialExportColumns: ExportColumn<MaterialProductionRowDTO>[] = [
  { header: "Unit", value: (row) => MATERIAL_KIND_META[row.kind].unit },
  { header: "Material", value: (row) => row.materialName },
  { header: "Opening", value: (row) => row.openingKg },
  { header: "Received", value: (row) => row.receivedKg },
  { header: "Used", value: (row) => row.consumedKg },
  { header: "Count corrections", value: (row) => row.adjustedKg },
  { header: "Closing", value: (row) => row.closingKg },
];

const productExportColumns: ExportColumn<ProductProductionRowDTO>[] = [
  { header: "Product", value: (row) => row.productName },
  { header: "SKU", value: (row) => row.productSku },
  {
    header: "crt size",
    value: (row) => CARTON_SIZE_META[row.cartonSize].label,
  },
  { header: "Opening (crt)", value: (row) => row.openingCartons },
  { header: "Produced (crt)", value: (row) => row.producedCartons },
  { header: "Sold (crt)", value: (row) => row.soldCartons },
  {
    header: "Count corrections (crt)",
    value: (row) => row.adjustedCartons,
  },
  { header: "Closing (crt)", value: (row) => row.closingCartons },
  { header: "Wax used (kg)", value: (row) => row.waxKg },
];

type Mode = ReportGranularity | "CUSTOM";

export function ProductionTab() {
  const [mode, setMode] = useState<Mode>("DAY");
  const [offset, setOffset] = useState(0);
  // Custom range mode (Epic 22): one report for the whole range, with a
  // daily (or weekly, for long ranges) trend.
  const [range, setRange] = useState<DateRangeValue>({ preset: "30d" });
  const unit = usePackingUnit((state) => state.unit);
  // The material view lives in `?view=` beside the hub's `?tab=`, so a
  // refresh or shared link keeps it. Native replaceState, like the hub:
  // switching views isn't a navigation.
  const searchParams = useSearchParams();
  const pathname = usePathname();
  const view = ParseMaterialView(searchParams.get("view"));
  function SetView(next: MaterialView) {
    const params = new URLSearchParams(searchParams.toString());
    params.set("tab", "production");
    params.set("view", next);
    window.history.replaceState(null, "", `${pathname}?${params}`);
  }
  const granularity: ReportGranularity = mode === "CUSTOM" ? "DAY" : mode;
  const { data, isLoading, isFetching } = useProductionReport(
    granularity,
    offset,
    true,
    mode === "CUSTOM" ? ResolveDateRange(range) : {},
  );

  const showMaterialAdjusted =
    data?.materials.some((row) => Number(row.adjustedKg) !== 0) ?? false;
  const showProductAdjusted =
    data?.products.some((row) => Number(row.adjustedCartons) !== 0) ?? false;
  const materialColumns = BuildMaterialColumns(showMaterialAdjusted);
  const packagingColumns = BuildMaterialColumns(
    data?.packaging.some((row) => Number(row.adjustedKg) !== 0) ?? false,
  );
  const productColumns = BuildProductColumns(showProductAdjusted, unit);

  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        {mode === "CUSTOM" ? (
          <DateRangeFilter
            value={range}
            onChange={setRange}
            presets={["7d", "30d", "month", "last-month", "90d", "year"]}
            className="w-60"
          />
        ) : (
          <div className="flex items-center gap-1">
            <Button
              variant="outline"
              size="icon"
              aria-label="Previous period"
              onClick={() => setOffset((value) => value - 1)}
            >
              <CaretLeftIcon />
            </Button>
            <div className="min-w-40 px-2 text-center">
              <div className="text-sm font-semibold">
                {data?.periodLabel ?? "…"}
              </div>
              <div className="text-xs text-muted-foreground">
                {offset === 0
                  ? CURRENT_LABEL[granularity]
                  : isFetching
                    ? "Loading…"
                    : "Past period"}
              </div>
            </div>
            <Button
              variant="outline"
              size="icon"
              aria-label="Next period"
              disabled={!data?.hasNext}
              onClick={() => setOffset((value) => Math.min(0, value + 1))}
            >
              <CaretRightIcon />
            </Button>
            {offset !== 0 && (
              <Button variant="ghost" size="sm" onClick={() => setOffset(0)}>
                {CURRENT_LABEL[granularity]}
              </Button>
            )}
          </div>
        )}
        <Select
          value={mode}
          onValueChange={(value) => {
            setMode(value as Mode);
            setOffset(0);
          }}
        >
          <SelectTrigger className="w-40" aria-label="Report period">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            {GRANULARITY_OPTIONS.map((option) => (
              <SelectItem key={option.value} value={option.value}>
                {option.label}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </div>

      <SegmentedControl
        name="material-view"
        legend="Material view"
        options={MATERIAL_VIEWS}
        value={view}
        onChange={SetView}
      />

      <div className={isFetching && !isLoading ? "opacity-70" : undefined}>
        {isLoading || !data ? (
          <MaterialViewSkeleton view={view} />
        ) : view === "overview" ? (
          <MaterialOverview data={data} unit={unit} />
        ) : view === "usage" ? (
          <MaterialUsage data={data} />
        ) : view === "flow" ? (
          <MaterialFlow data={data} unit={unit} />
        ) : view === "runway" ? (
          <MaterialRunway data={data} />
        ) : view === "cartons" ? (
          <MaterialPackaging data={data} kind="CARTON" />
        ) : view === "packets" ? (
          <MaterialPackaging data={data} kind="PACKET" />
        ) : (
          <WaxCheckChart data={data} />
        )}
      </div>

      <Section
        title="Finished goods"
        description="Opening + Produced − Sold ± Count corrections = Closing, like the paper Daily Stock Report."
        actions={
          data && (
            <ExportMenu
              filename="production-products"
              title={`Production — finished goods — ${data.periodLabel}`}
              columns={productExportColumns}
              rows={data.products}
            />
          )
        }
      >
        {isLoading || !data ? (
          <TableSkeleton columns={productColumns.length} />
        ) : (
          <DataTable
            clientPageSize={20}
            columns={productColumns}
            data={data.products}
            getRowKey={(row) => row.productId}
            emptyMessage="No products yet."
          />
        )}
      </Section>

      <Section
        title="Raw materials"
        description="In kg. Wax used in production is taken off automatically when stock is accepted; a wax count records any difference."
        actions={
          data && (
            <ExportMenu
              filename="production-materials"
              title={`Production — raw materials — ${data.periodLabel}`}
              columns={materialExportColumns}
              rows={data.materials}
            />
          )
        }
      >
        {isLoading || !data ? (
          <TableSkeleton columns={materialColumns.length} />
        ) : (
          <DataTable
            clientPageSize={20}
            columns={materialColumns}
            data={data.materials}
            getRowKey={(row) => row.materialId}
            emptyMessage="No raw materials yet."
          />
        )}
      </Section>

      <Section
        title="Packaging"
        description="crt and pkt. Sales use them up automatically: 1 crt + 30 pkt per whole crt sold, 1 pkt per loose pkt; voided sales give them back."
        actions={
          data && (
            <ExportMenu
              filename="production-packaging"
              title={`Production — packaging — ${data.periodLabel}`}
              columns={materialExportColumns}
              rows={data.packaging}
            />
          )
        }
      >
        {isLoading || !data ? (
          <TableSkeleton columns={packagingColumns.length} />
        ) : (
          <DataTable
            clientPageSize={20}
            columns={packagingColumns}
            data={data.packaging}
            getRowKey={(row) => row.materialId}
            emptyMessage="No packaging yet."
          />
        )}
      </Section>
    </div>
  );
}
