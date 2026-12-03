"use client";

import {
  FormatDateTime,
  FormatKg,
  FormatNumber,
  FormatShortDate,
} from "@/lib/format";
import { FormatPacking } from "@/lib/packing";
import { ReceivedSuffix } from "@/lib/received-date";
import { TrendLineChart } from "./trend-line-chart";

export interface BalanceEvent {
  id: string;
  createdAt: string;
  // Set on receipts (and the wax an accept used); shown in the tooltip
  // when it is an earlier day than the entry.
  receivedAt?: string | null;
  balanceAfterKg: string;
  // Finished-goods ledgers also carry cartons; raw materials don't.
  balanceAfterCartons?: string;
}

// How a stock or raw-material balance moved over its most recent ledger
// entries (Epic 21) — one point per movement, oldest to newest, with the
// low-stock alert level as a dashed guide when one is set. Reuses the
// ledger's own balanceAfter snapshots, so it needs no extra endpoint.
export function BalanceHistoryChart({
  entries,
  threshold,
  unit = "kg",
}: {
  // Newest first, as the ledger API returns them.
  entries: BalanceEvent[];
  // Alert level, in the same unit as the chart.
  threshold?: string | null;
  unit?: "kg" | "crt";
}) {
  const Format =
    unit === "crt"
      ? (value: number | string) => FormatPacking(value)
      : FormatKg;
  // Entry order, not received order: each point is the running balance
  // right after that entry, and only reads true in the order the entries
  // were made. A backdated receipt says so in its tooltip instead.
  const chronological = [...entries].reverse();

  if (chronological.length < 2) {
    return (
      <p className="rounded-xl border border-dashed border-border px-4 py-8 text-center text-sm text-muted-foreground">
        A chart appears once there are at least two stock movements.
      </p>
    );
  }

  return (
    <TrendLineChart
      points={chronological.map((entry) => ({
        key: entry.id,
        label: FormatShortDate(entry.createdAt),
        tooltipLabel: `${FormatDateTime(entry.createdAt)}${ReceivedSuffix(entry.receivedAt ?? null, entry.createdAt)}`,
        values: {
          balance: Number(
            unit === "crt"
              ? (entry.balanceAfterCartons ?? 0)
              : entry.balanceAfterKg,
          ),
        },
      }))}
      series={[
        {
          key: "balance",
          label: "Balance",
          color: "var(--color-chart-series-2)",
        },
      ]}
      valueFormatter={Format}
      axisFormatter={(value) => FormatNumber(value, 0)}
      referenceLine={
        threshold
          ? {
              value: Number(threshold),
              label: `Alert level ${Format(threshold)}`,
            }
          : null
      }
    />
  );
}
