"use client";

import {
  CheckCircleIcon,
  MinusCircleIcon,
  WarningIcon,
  XCircleIcon,
} from "@phosphor-icons/react";
import Link from "next/link";
import { ToneBadge } from "@/components/ui/tone-badge";
import { FormatMaterialQuantity } from "@/features/raw-materials/material-units";
import { FormatNumber, Pluralize } from "@/lib/format";
import type { ProductionReportDTO } from "../validators/analytics.schema";
import { ChartPanel, type ChartTable } from "./chart-panel";
import {
  RUNWAY_CRITICAL_DAYS,
  RUNWAY_WARN_DAYS,
  RunwayStatusFor,
  SortByRunway,
} from "./material-chart-math";
import { FormatDays, N } from "./material-view-data";
import { RUNWAY_TONE, RunwayBar } from "./runway-bar";

// The bar's full length; anything lasting longer reads as a full bar.
const RUNWAY_SCALE_DAYS = 30;

const STATUS_META = {
  critical: { label: "Critical", icon: XCircleIcon },
  warning: { label: "Low", icon: WarningIcon },
  good: { label: "OK", icon: CheckCircleIcon },
  idle: { label: "Not used", icon: MinusCircleIcon },
} as const;

export function MaterialRunway({ data }: { data: ProductionReportDTO }) {
  const rows = SortByRunway(
    [...data.materials, ...data.packaging].map((row) => {
      const daysLeft = row.daysLeft === null ? null : N(row.daysLeft);
      const needed = row.neededForStock === null ? null : N(row.neededForStock);
      return {
        row,
        name: row.materialName,
        daysLeft,
        status: RunwayStatusFor(daysLeft),
        // A packet (or the carton) that runs out before the finished
        // goods it's needed for are sold.
        shortBy:
          needed !== null && needed > N(row.closingKg)
            ? needed - Math.max(0, N(row.closingKg))
            : null,
      };
    }),
  );
  const critical = rows.filter((item) => item.status === "critical");
  const short = rows.filter((item) => item.shortBy !== null);
  const windowDays = FormatNumber(data.windowDays, 0);

  const summary = [
    critical.length > 0
      ? `${Pluralize(critical.length, "material")} run${critical.length === 1 ? "s" : ""} out within ${RUNWAY_CRITICAL_DAYS} days: ${critical.map((item) => item.name).join(", ")}.`
      : `Nothing runs out within ${RUNWAY_CRITICAL_DAYS} days at the current rate.`,
    short.length > 0
      ? `Not enough for the stock on hand: ${short.map((item) => item.name).join(", ")}.`
      : "",
  ]
    .filter(Boolean)
    .join(" ");

  const table: ChartTable = {
    columns: [
      { key: "material", header: "Material" },
      { key: "onHand", header: "On hand", numeric: true },
      { key: "avg", header: "Avg per day", numeric: true },
      { key: "days", header: "Days left", numeric: true },
      { key: "status", header: "Status" },
      { key: "stock", header: "For stock on hand" },
    ],
    rows: rows.map((item) => ({
      key: item.row.materialId,
      cells: {
        material: item.name,
        onHand: FormatMaterialQuantity(item.row.closingKg, item.row.kind),
        avg: FormatMaterialQuantity(item.row.avgDailyUse, item.row.kind),
        days: FormatDays(item.daysLeft),
        status: STATUS_META[item.status].label,
        stock:
          item.row.neededForStock === null
            ? "—"
            : item.shortBy !== null
              ? `Short ${FormatMaterialQuantity(item.shortBy, item.row.kind)}`
              : "Enough",
      },
    })),
  };

  return (
    <ChartPanel
      title="Stock runway"
      description={`Days each material lasts at its average daily use over the last ${windowDays} ${Number(windowDays) === 1 ? "day" : "days"}. Critical under ${RUNWAY_CRITICAL_DAYS} days, low under ${RUNWAY_WARN_DAYS}; the bar is ${RUNWAY_SCALE_DAYS} days long.`}
      summary={summary}
      table={table}
    >
      {rows.length === 0 ? (
        <p className="text-sm text-muted-foreground">No materials yet.</p>
      ) : (
        <ul className="flex flex-col divide-y divide-border">
          {rows.map((item) => {
            const meta = STATUS_META[item.status];
            return (
              <li
                key={item.row.materialId}
                className="grid grid-cols-[1fr_auto] items-center gap-x-4 gap-y-1.5 py-2.5 sm:grid-cols-[minmax(8rem,12rem)_1fr_auto]"
              >
                <div className="flex min-w-0 flex-col">
                  <Link
                    href={`/manager/materials/${item.row.materialId}`}
                    className="truncate text-sm font-medium hover:underline"
                  >
                    {item.name}
                  </Link>
                  <span className="text-xs text-muted-foreground tabular-nums">
                    {FormatMaterialQuantity(item.row.closingKg, item.row.kind)}{" "}
                    on hand ·{" "}
                    {FormatMaterialQuantity(
                      item.row.avgDailyUse,
                      item.row.kind,
                    )}
                    /day
                  </span>
                </div>
                <div className="col-span-2 row-start-2 flex flex-col gap-1 sm:col-span-1 sm:row-start-auto">
                  <RunwayBar
                    daysLeft={item.daysLeft}
                    status={item.status}
                    scaleDays={RUNWAY_SCALE_DAYS}
                  />
                  {item.shortBy !== null && (
                    <span className="flex items-center gap-1.5 text-xs text-muted-foreground">
                      <WarningIcon
                        weight="fill"
                        className="size-3.5"
                        style={{ color: "var(--color-status-warning)" }}
                      />
                      Runs out before the stock on hand sells: short{" "}
                      {FormatMaterialQuantity(item.shortBy, item.row.kind)}
                    </span>
                  )}
                </div>
                <div className="flex items-center justify-end gap-2 text-right">
                  <span className="whitespace-nowrap text-sm font-medium tabular-nums">
                    {FormatDays(item.daysLeft)}
                  </span>
                  <ToneBadge
                    tone={RUNWAY_TONE[item.status]}
                    icon={meta.icon}
                    className="sr-only sm:not-sr-only"
                  >
                    {meta.label}
                  </ToneBadge>
                </div>
              </li>
            );
          })}
        </ul>
      )}
    </ChartPanel>
  );
}
