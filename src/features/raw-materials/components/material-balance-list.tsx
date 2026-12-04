"use client";

import Link from "next/link";
import { useState } from "react";
import {
  DataTable,
  type DataTableColumn,
  TableSkeleton,
} from "@/components/ui/data-table";
import { ExportMenu } from "@/components/ui/export-menu";
import { ListSearch } from "@/components/ui/list-search";
import { type SortOption, SortSelect } from "@/components/ui/sort-select";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { ToneBadge } from "@/components/ui/tone-badge";
import { StockStatusBadge } from "@/features/stock/components/stock-status-badge";
import { NeedsStockAttention } from "@/features/stock/stock-status";
import { BusinessDateKey } from "@/lib/business-time";
import type { ExportColumn } from "@/lib/export/export-column";
import { FormatDate, FormatRelative } from "@/lib/format";
import { MAX_PAGE_SIZE } from "@/lib/pagination";
import { useListParams } from "@/lib/use-list-params";
import { cn } from "@/lib/utils";
import { useRawMaterialBalances } from "../hooks/use-raw-materials";
import { MATERIAL_KIND_BADGE } from "../labels";
import { ClassifyMaterial } from "../material-status";
import {
  FormatMaterialQuantity,
  MATERIAL_KIND_META,
  RAW_MATERIAL_KINDS,
  type RawMaterialKind,
} from "../material-units";
import { FetchRawMaterialBalances } from "../services/raw-material.service";
import type { RawMaterialBalanceDTO } from "../validators/raw-material.schema";

// All, then one tab per kind — the same split as the receive dialog.
type KindTab = "ALL" | RawMaterialKind;

const KIND_TABS: { value: KindTab; label: string }[] = [
  { value: "ALL", label: "All" },
  { value: "GENERAL", label: "Materials (kg)" },
  ...RAW_MATERIAL_KINDS.filter((kind) => kind !== "GENERAL").map((kind) => ({
    value: kind,
    label: MATERIAL_KIND_META[kind].label,
  })),
];

type MaterialSort = "default" | "name" | "quantity";

const SORT_OPTIONS: SortOption<MaterialSort>[] = [
  { key: "default", dir: "asc", label: "Default order" },
  { key: "name", dir: "asc", label: "Name A–Z" },
  { key: "name", dir: "desc", label: "Name Z–A" },
  { key: "quantity", dir: "asc", label: "Least remaining" },
  { key: "quantity", dir: "desc", label: "Most remaining" },
];

export function MaterialBalanceList({
  detailHrefBase,
}: {
  // When set, material names link to `${detailHrefBase}/${materialId}`
  // (the Manager's ledger-detail page). Omitted for the Inventory
  // Manager's view, which records activity from this same page instead.
  detailHrefBase?: string;
}) {
  const list = useListParams<MaterialSort>("default");
  const [kindTab, setKindTab] = useState<KindTab>("ALL");
  const params = {
    ...list.params,
    kind: kindTab === "ALL" ? undefined : kindTab,
  };
  const {
    data: result,
    isLoading,
    isFetching,
  } = useRawMaterialBalances(params);

  function ChangeKind(next: string) {
    setKindTab(next as KindTab);
    list.setPage(1);
  }

  const columns: DataTableColumn<RawMaterialBalanceDTO>[] = [
    {
      key: "name",
      header: "Material",
      sortKey: "name",
      cell: (balance) => (
        <span className="flex flex-col gap-0.5">
          {detailHrefBase ? (
            <Link
              href={`${detailHrefBase}/${balance.materialId}`}
              className="font-medium underline-offset-4 hover:underline"
            >
              {balance.materialName}
            </Link>
          ) : (
            <span className="font-medium">{balance.materialName}</span>
          )}
          {balance.kind !== "GENERAL" && (
            <span className="text-xs text-muted-foreground">
              {balance.usedBy.length > 0
                ? `Used by ${balance.usedBy.map((product) => product.name).join(", ")}`
                : "Not used by any product"}
            </span>
          )}
        </span>
      ),
    },
    {
      key: "kind",
      header: "Type",
      cell: (balance) => (
        <ToneBadge tone={MATERIAL_KIND_BADGE[balance.kind].tone}>
          {MATERIAL_KIND_BADGE[balance.kind].label}
        </ToneBadge>
      ),
    },
    {
      key: "quantity",
      header: "On hand",
      sortKey: "quantity",
      // Low, critical, out and negative show a badge — the same statuses
      // the Dashboard and the notification bell raise (2026-11-28).
      cell: (balance) => {
        const quantity = Number(balance.quantityKg);
        const status = ClassifyMaterial(
          balance.quantityKg,
          balance.lowStockThreshold,
        );
        return (
          <span className="inline-flex items-center gap-2">
            <span
              className={cn(
                "font-medium tabular-nums",
                quantity < 0 && "text-destructive",
              )}
            >
              {FormatMaterialQuantity(balance.quantityKg, balance.kind)}
            </span>
            {NeedsStockAttention(status) && (
              <StockStatusBadge status={status} />
            )}
          </span>
        );
      },
    },
    {
      key: "threshold",
      header: "Alert level",
      cell: (balance) =>
        balance.lowStockThreshold === null
          ? "Not set"
          : FormatMaterialQuantity(balance.lowStockThreshold, balance.kind),
      className: "tabular-nums text-muted-foreground",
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
      // Only packaging goes out with sales.
      cell: (balance) =>
        balance.kind === "GENERAL"
          ? "—"
          : balance.lastSoldAt
            ? FormatDate(balance.lastSoldAt)
            : "Never",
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

  const exportColumns: ExportColumn<RawMaterialBalanceDTO>[] = [
    { header: "Material", value: (balance) => balance.materialName },
    {
      header: "Type",
      value: (balance) => MATERIAL_KIND_BADGE[balance.kind].label,
    },
    { header: "On hand", value: (balance) => balance.quantityKg },
    {
      header: "Alert level",
      value: (balance) => balance.lowStockThreshold ?? "",
    },
    {
      header: "Unit",
      value: (balance) => MATERIAL_KIND_META[balance.kind].unit,
    },
    {
      header: "Used by",
      value: (balance) =>
        balance.usedBy.map((product) => product.name).join(", "),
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
      <Tabs value={kindTab} onValueChange={ChangeKind}>
        <TabsList aria-label="Kind of material">
          {KIND_TABS.map((tab) => (
            <TabsTrigger key={tab.value} value={tab.value}>
              {tab.label}
            </TabsTrigger>
          ))}
        </TabsList>
      </Tabs>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex w-full flex-wrap items-center gap-2 sm:w-auto">
          <ListSearch
            placeholder="Search materials…"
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
          filename="material-balances"
          title="Raw material balances"
          columns={exportColumns}
          rows={() =>
            FetchRawMaterialBalances({
              ...params,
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
            getRowKey={(balance) => balance.materialId}
            emptyMessage="No raw materials match."
            sort={list.sort}
            pagination={list.Bind(result?.pagination)}
          />
        </div>
      )}
    </div>
  );
}
