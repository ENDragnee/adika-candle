"use client";

import Link from "next/link";
import {
  DataTable,
  type DataTableColumn,
  TableSkeleton,
} from "@/components/ui/data-table";
import { ExportMenu } from "@/components/ui/export-menu";
import { ListSearch } from "@/components/ui/list-search";
import { type SortOption, SortSelect } from "@/components/ui/sort-select";
import { BusinessDateKey } from "@/lib/business-time";
import type { ExportColumn } from "@/lib/export/export-column";
import { FormatDate, FormatRelative } from "@/lib/format";
import { FormatPacking, FormatPackingBreakdown } from "@/lib/packing";
import { MAX_PAGE_SIZE } from "@/lib/pagination";
import { useListParams } from "@/lib/use-list-params";
import { cn } from "@/lib/utils";
import { useStockBalances } from "../hooks/use-stock";
import { FetchStockBalances } from "../services/stock.service";
import { ClassifyStock } from "../stock-status";
import type { StockBalanceDTO } from "../validators/stock.schema";
import { STOCK_STATUS_META, StockStatusBadge } from "./stock-status-badge";

type StockSort = "default" | "name" | "quantity";

const SORT_OPTIONS: SortOption<StockSort>[] = [
  { key: "default", dir: "asc", label: "Default order" },
  { key: "name", dir: "asc", label: "Name A–Z" },
  { key: "name", dir: "desc", label: "Name Z–A" },
  { key: "quantity", dir: "asc", label: "Least remaining" },
  { key: "quantity", dir: "desc", label: "Most remaining" },
];

function StatusOf(balance: StockBalanceDTO) {
  return ClassifyStock(
    Number(balance.quantityCartons),
    balance.thresholdCartons === null ? null : Number(balance.thresholdCartons),
  );
}

export function StockBalanceList({
  detailHrefBase,
}: {
  // When set, product names link to `${detailHrefBase}/${productId}`
  // (the Manager's ledger-detail page). Omitted for the Inventory
  // Manager's read-only view, which has no detail page.
  detailHrefBase?: string;
}) {
  const list = useListParams<StockSort>("default");
  const { data: result, isLoading, isFetching } = useStockBalances(list.params);

  const columns: DataTableColumn<StockBalanceDTO>[] = [
    {
      key: "name",
      header: "Product",
      sortKey: "name",
      cell: (balance) => (
        <span className="flex flex-col">
          {detailHrefBase ? (
            <Link
              href={`${detailHrefBase}/${balance.productId}`}
              className="font-medium underline-offset-4 hover:underline"
            >
              {balance.productName}
            </Link>
          ) : (
            <span className="font-medium">{balance.productName}</span>
          )}
          <span className="text-xs text-muted-foreground">
            {balance.productSku}
            {!balance.isActive && " · inactive"}
          </span>
        </span>
      ),
    },
    {
      key: "status",
      header: "Status",
      cell: (balance) => <StockStatusBadge status={StatusOf(balance)} />,
    },
    {
      key: "quantity",
      header: "Remaining",
      sortKey: "quantity",
      cell: (balance) => (
        <span
          className={cn(
            "font-medium tabular-nums",
            Number(balance.quantityKg) < 0 && "text-destructive",
          )}
        >
          {FormatPackingBreakdown(balance.quantityCartons)}
        </span>
      ),
      className: "text-right",
    },
    {
      key: "threshold",
      header: "Alert level",
      cell: (balance) =>
        balance.thresholdCartons === null
          ? "Not set"
          : FormatPacking(balance.thresholdCartons),
      className: "text-right tabular-nums text-muted-foreground",
    },
    {
      key: "received",
      header: "Last received",
      cell: (balance) =>
        balance.lastReceivedAt ? FormatDate(balance.lastReceivedAt) : "Never",
      className: "text-muted-foreground",
    },
    {
      key: "sold",
      header: "Last sold",
      cell: (balance) =>
        balance.lastSoldAt ? FormatDate(balance.lastSoldAt) : "Never",
      className: "text-muted-foreground",
    },
    {
      key: "updated",
      header: "Last movement",
      cell: (balance) =>
        balance.updatedAt
          ? FormatRelative(balance.updatedAt)
          : "No activity yet",
      className: "text-muted-foreground",
    },
  ];

  const exportColumns: ExportColumn<StockBalanceDTO>[] = [
    { header: "Product", value: (balance) => balance.productName },
    { header: "SKU", value: (balance) => balance.productSku },
    {
      header: "Status",
      value: (balance) => STOCK_STATUS_META[StatusOf(balance)].label,
    },
    {
      header: "Remaining (crt)",
      value: (balance) => balance.quantityCartons,
    },
    {
      header: "Remaining",
      value: (balance) => FormatPackingBreakdown(balance.quantityCartons),
    },
    {
      header: "Alert level (crt)",
      value: (balance) => balance.thresholdCartons ?? "",
    },
    {
      header: "Last received",
      value: (balance) =>
        balance.lastReceivedAt
          ? BusinessDateKey(new Date(balance.lastReceivedAt))
          : "",
    },
    {
      header: "Last sold",
      value: (balance) =>
        balance.lastSoldAt ? BusinessDateKey(new Date(balance.lastSoldAt)) : "",
    },
    { header: "Last movement", value: (balance) => balance.updatedAt ?? "" },
  ];

  return (
    <div className="flex flex-col gap-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex w-full flex-wrap items-center gap-2 sm:w-auto">
          <ListSearch
            placeholder="Search name or SKU…"
            onSearch={list.setSearch}
            className="w-full sm:w-64"
          />
          <SortSelect
            options={SORT_OPTIONS}
            sortKey={list.sortKey}
            dir={list.dir}
            onChange={list.SetSort}
            className="w-full sm:w-44"
          />
        </div>
        <ExportMenu
          filename="stock-balances"
          title="Stock balances"
          columns={exportColumns}
          rows={() =>
            FetchStockBalances({
              ...list.params,
              page: 1,
              pageSize: MAX_PAGE_SIZE,
            }).then((page) => page.data)
          }
        />
      </div>
      {isLoading ? (
        <TableSkeleton columns={columns.length} />
      ) : (
        <div className={cn(isFetching && "opacity-70 transition-opacity")}>
          <DataTable
            columns={columns}
            data={result?.data ?? []}
            getRowKey={(balance) => balance.productId}
            emptyMessage="No products match."
            sort={list.sort}
            pagination={list.Bind(result?.pagination)}
          />
        </div>
      )}
    </div>
  );
}
