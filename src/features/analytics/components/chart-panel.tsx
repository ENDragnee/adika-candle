"use client";

import { ChartBarIcon, TableIcon } from "@phosphor-icons/react";
import type * as React from "react";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Section } from "@/components/ui/section";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { cn } from "@/lib/utils";

export interface ChartTableColumn {
  key: string;
  header: string;
  numeric?: boolean;
}

export interface ChartTable {
  columns: ChartTableColumn[];
  rows: { key: string; cells: Record<string, React.ReactNode> }[];
}

// A titled chart with its two text equivalents (dataviz: tooltips never
// gate a value): a one-line summary under the chart, and a "View as
// table" switch that swaps the chart for the numbers behind it.
export function ChartPanel({
  title,
  description,
  summary,
  table,
  actions,
  children,
  className,
}: {
  title: string;
  description?: React.ReactNode;
  // Plain-language reading of the chart; also the chart's aria label.
  summary: string;
  table: ChartTable;
  actions?: React.ReactNode;
  children: React.ReactNode;
  className?: string;
}) {
  const [asTable, setAsTable] = useState(false);

  return (
    <Section
      title={title}
      description={description}
      className={className}
      actions={
        <>
          {actions}
          <Button
            variant="ghost"
            size="sm"
            aria-pressed={asTable}
            onClick={() => setAsTable((value) => !value)}
          >
            {asTable ? <ChartBarIcon /> : <TableIcon />}
            {asTable ? "View as chart" : "View as table"}
          </Button>
        </>
      }
    >
      {asTable ? (
        <ChartDataTable table={table} caption={summary} />
      ) : (
        <figure className="flex flex-col gap-2">
          <div role="img" aria-label={summary}>
            {children}
          </div>
          <figcaption className="text-xs text-muted-foreground">
            {summary}
          </figcaption>
        </figure>
      )}
    </Section>
  );
}

function ChartDataTable({
  table,
  caption,
}: {
  table: ChartTable;
  caption: string;
}) {
  return (
    <div className="max-h-96 overflow-auto rounded-lg border">
      <Table>
        <caption className="sr-only">{caption}</caption>
        <TableHeader>
          <TableRow>
            {table.columns.map((column) => (
              <TableHead
                key={column.key}
                className={cn(column.numeric && "text-right")}
              >
                {column.header}
              </TableHead>
            ))}
          </TableRow>
        </TableHeader>
        <TableBody>
          {table.rows.length === 0 ? (
            <TableRow>
              <TableCell
                colSpan={table.columns.length}
                className="text-center text-muted-foreground"
              >
                No data in this period.
              </TableCell>
            </TableRow>
          ) : (
            table.rows.map((row) => (
              <TableRow key={row.key}>
                {table.columns.map((column) => (
                  <TableCell
                    key={column.key}
                    className={cn(column.numeric && "text-right tabular-nums")}
                  >
                    {row.cells[column.key]}
                  </TableCell>
                ))}
              </TableRow>
            ))
          )}
        </TableBody>
      </Table>
    </div>
  );
}

// Shared hover tooltip box for the material charts: value first (strong),
// label after (dataviz: "values lead, labels follow").
export function ChartTooltip({
  title,
  rows,
  className,
  style,
}: {
  title: string;
  rows: { key: string; label: string; value: string; color?: string }[];
  className?: string;
  style?: React.CSSProperties;
}) {
  return (
    <div
      className={cn(
        "pointer-events-none absolute z-10 min-w-32 rounded-lg bg-popover px-2.5 py-1.5 text-xs text-popover-foreground shadow-md ring-1 ring-foreground/10",
        className,
      )}
      style={style}
    >
      <div className="mb-1 font-medium text-foreground">{title}</div>
      {rows.map((row) => (
        <div
          key={row.key}
          className="flex items-center justify-between gap-3 text-muted-foreground"
        >
          <span className="flex items-center gap-1.5">
            {row.color && (
              <span
                className="h-0.5 w-2.5 rounded-full"
                style={{ backgroundColor: row.color }}
              />
            )}
            {row.label}
          </span>
          <span className="font-medium tabular-nums text-foreground">
            {row.value}
          </span>
        </div>
      ))}
    </div>
  );
}

// Legend chips: a swatch that mirrors the mark (bar = square, line =
// stroke) and the label in text ink.
export function ChartLegend({
  items,
  mark = "bar",
}: {
  items: { key: string; label: string; color: string }[];
  mark?: "bar" | "line";
}) {
  return (
    <div className="flex flex-wrap gap-x-4 gap-y-1 text-xs">
      {items.map((item) => (
        <span key={item.key} className="flex items-center gap-1.5">
          <span
            className={cn(
              mark === "line"
                ? "h-0.5 w-3 rounded-full"
                : "size-2.5 rounded-sm",
            )}
            style={{ backgroundColor: item.color }}
          />
          <span className="text-muted-foreground">{item.label}</span>
        </span>
      ))}
    </div>
  );
}
