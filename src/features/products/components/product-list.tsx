"use client";

import { WarningIcon } from "@phosphor-icons/react";
import Link from "next/link";
import type * as React from "react";
import { useHasPermission } from "@/components/providers/permissions-provider";
import {
  DataTable,
  type DataTableColumn,
  TableSkeleton,
} from "@/components/ui/data-table";
import { ExportMenu } from "@/components/ui/export-menu";
import { ListSearch } from "@/components/ui/list-search";
import { type SortOption, SortSelect } from "@/components/ui/sort-select";
import { ToneBadge } from "@/components/ui/tone-badge";
import type { ExportColumn } from "@/lib/export/export-column";
import { FetchAllPages } from "@/lib/fetch-all-pages";
import { FormatMoney, FormatPercent } from "@/lib/format";
import { useListParams } from "@/lib/use-list-params";
import { cn } from "@/lib/utils";
import { useProducts } from "../hooks/use-products";
import { PRICE_PERMISSION } from "../price-access";
import { FetchProducts } from "../services/product.service";
import type { ProductDTO } from "../validators/product.schema";

function Margin(product: ProductDTO): number | null {
  if (product.currentPrice === null || product.currentCost === null) {
    return null;
  }
  const price = Number(product.currentPrice);
  return price > 0
    ? ((price - Number(product.currentCost)) / price) * 100
    : null;
}

function Missing({ children }: { children: React.ReactNode }) {
  return (
    <span className="inline-flex items-center gap-1 text-muted-foreground">
      <WarningIcon
        weight="fill"
        className="size-3.5"
        style={{ color: "var(--color-status-warning)" }}
      />
      {children}
    </span>
  );
}

type ProductSort = "default" | "name" | "sku" | "createdAt";

const SORT_OPTIONS: SortOption<ProductSort>[] = [
  { key: "default", dir: "asc", label: "Default order" },
  { key: "name", dir: "asc", label: "Name A–Z" },
  { key: "name", dir: "desc", label: "Name Z–A" },
  { key: "sku", dir: "asc", label: "SKU" },
  { key: "createdAt", dir: "desc", label: "Newest first" },
  { key: "createdAt", dir: "asc", label: "Oldest first" },
];

const allColumns: DataTableColumn<ProductDTO>[] = [
  {
    key: "name",
    header: "Product",
    sortKey: "name",
    cell: (product) => (
      <span className="flex flex-col">
        <Link
          href={`/manager/products/${product.id}`}
          className="font-medium underline-offset-4 hover:underline"
        >
          {product.name}
        </Link>
        <span className="text-xs text-muted-foreground">{product.sku}</span>
      </span>
    ),
  },
  {
    key: "category",
    header: "Category",
    cell: (product) => product.category.name,
    className: "text-muted-foreground",
  },
  {
    key: "price",
    header: "Price / crt",
    cell: (product) =>
      product.currentPrice === null ? (
        <Missing>Not set</Missing>
      ) : (
        FormatMoney(product.currentPrice)
      ),
    className: "text-right tabular-nums",
  },
  {
    key: "cost",
    header: "Cost / crt",
    cell: (product) =>
      product.currentCost === null ? (
        <Missing>Not set</Missing>
      ) : (
        FormatMoney(product.currentCost)
      ),
    className: "text-right tabular-nums",
  },
  {
    key: "margin",
    header: "Margin",
    cell: (product) => {
      const margin = Margin(product);
      return (
        <span
          className={cn(
            "tabular-nums",
            margin === null && "text-muted-foreground",
          )}
          style={
            margin !== null && margin < 0
              ? { color: "var(--color-status-critical)" }
              : undefined
          }
        >
          {FormatPercent(margin)}
        </span>
      );
    },
    className: "text-right",
  },
  {
    key: "status",
    header: "Status",
    cell: (product) => (
      <ToneBadge tone={product.isActive ? "good" : "neutral"}>
        {product.isActive ? "Active" : "Inactive"}
      </ToneBadge>
    ),
  },
];

const allExportColumns: ExportColumn<ProductDTO>[] = [
  { header: "Name", value: (product) => product.name },
  { header: "SKU", value: (product) => product.sku },
  { header: "Category", value: (product) => product.category.name },
  { header: "Price / crt", value: (product) => product.currentPrice ?? "" },
  { header: "Cost / crt", value: (product) => product.currentCost ?? "" },
  {
    header: "Margin %",
    value: (product) => Margin(product)?.toFixed(1) ?? "",
  },
  {
    header: "Status",
    value: (product) => (product.isActive ? "Active" : "Inactive"),
  },
];

// Columns derived from cost (cost and margin), hidden without product:cost;
// price (and margin) hidden without product:price.
const COST_COLUMN_KEYS = new Set(["cost", "margin"]);
const COST_EXPORT_HEADERS = new Set(["Cost / crt", "Margin %"]);
const PRICE_COLUMN_KEYS = new Set(["price", "margin"]);
const PRICE_EXPORT_HEADERS = new Set(["Price / crt", "Margin %"]);

export function ProductList({ canSeeCost }: { canSeeCost: boolean }) {
  const canSeePrice = useHasPermission(PRICE_PERMISSION);
  const Hidden = (key: string, costKeys: Set<string>, priceKeys: Set<string>) =>
    (!canSeeCost && costKeys.has(key)) || (!canSeePrice && priceKeys.has(key));
  const columns = allColumns.filter(
    (column) => !Hidden(column.key, COST_COLUMN_KEYS, PRICE_COLUMN_KEYS),
  );
  const exportColumns = allExportColumns.filter(
    (column) =>
      !Hidden(column.header, COST_EXPORT_HEADERS, PRICE_EXPORT_HEADERS),
  );
  const list = useListParams<ProductSort>("default");
  const { data: result, isLoading, isFetching } = useProducts(list.params);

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
          filename="products"
          title="Products"
          columns={exportColumns}
          rows={() =>
            FetchAllPages((page) => FetchProducts({ ...list.params, ...page }))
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
            getRowKey={(product) => product.id}
            emptyMessage="No products match."
            sort={list.sort}
            pagination={list.Bind(result?.pagination)}
          />
        </div>
      )}
    </div>
  );
}
