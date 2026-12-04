"use client";

import { ReceivedDateCell } from "@/components/inventory/change-received-date-dialog";
import {
  DataTable,
  type DataTableColumn,
  TableSkeleton,
} from "@/components/ui/data-table";
import { ExportMenu } from "@/components/ui/export-menu";
import { ToneBadge } from "@/components/ui/tone-badge";
import type { ExportColumn } from "@/lib/export/export-column";
import { FormatDate, FormatDateTime } from "@/lib/format";
import { FormatPacking, FormatPackingBreakdown } from "@/lib/packing";
import { MAX_PAGE_SIZE } from "@/lib/pagination";
import { usePagination } from "@/lib/use-pagination";
import { cn } from "@/lib/utils";
import {
  useChangeStockReceivedDate,
  useProductLedger,
} from "../hooks/use-stock";
import { STOCK_ENTRY_META } from "../labels";
import { FetchProductLedger } from "../services/stock.service";
import type { StockLedgerEntryDTO } from "../validators/stock.schema";

function BuildColumns(
  changeDate: ChangeDate | null,
): DataTableColumn<StockLedgerEntryDTO>[] {
  return [
    {
      key: "date",
      header: "Recorded",
      cell: (entry) => FormatDateTime(entry.createdAt),
    },
    {
      key: "type",
      header: "What happened",
      cell: (entry) => (
        <ToneBadge tone={STOCK_ENTRY_META[entry.type].tone}>
          {STOCK_ENTRY_META[entry.type].label}
        </ToneBadge>
      ),
    },
    {
      key: "received",
      header: "Received / sold on",
      cell: (entry) =>
        entry.type === "ACCEPT" ? (
          <ReceivedDateCell
            entry={entry}
            itemLabel={FormatPacking(entry.quantityCartons, "CARTON")}
            onChange={
              changeDate
                ? (receivedDate) => changeDate.run(entry.id, receivedDate)
                : undefined
            }
            isPending={changeDate?.isPending}
          />
        ) : entry.soldAt ? (
          FormatDate(entry.soldAt)
        ) : (
          "—"
        ),
    },
    {
      key: "change",
      header: "Change",
      cell: (entry) => (
        <span
          className={cn(
            "font-medium tabular-nums",
            Number(entry.quantityKg) < 0 && "text-muted-foreground",
          )}
        >
          {FormatPacking(entry.quantityCartons, "CARTON", { signed: true })}
        </span>
      ),
      className: "text-right",
    },
    {
      key: "balance",
      header: "Balance after",
      cell: (entry) => FormatPackingBreakdown(entry.balanceAfterCartons),
      className: "text-right tabular-nums",
    },
    {
      key: "detail",
      header: "Details",
      cell: (entry) => (
        <span className="flex flex-col text-muted-foreground">
          {entry.note && <span className="text-xs">{entry.note}</span>}
          {!entry.note && "—"}
        </span>
      ),
      className: "max-w-72 whitespace-normal",
    },
    {
      key: "by",
      header: "By",
      cell: (entry) => entry.createdByName ?? "—",
      className: "text-muted-foreground",
    },
  ];
}

const exportColumns: ExportColumn<StockLedgerEntryDTO>[] = [
  { header: "Recorded", value: (entry) => FormatDateTime(entry.createdAt) },
  {
    header: "What happened",
    value: (entry) => STOCK_ENTRY_META[entry.type].label,
  },
  {
    header: "Received / sold on",
    value: (entry) =>
      entry.type === "ACCEPT"
        ? FormatDate(entry.receivedAt ?? entry.createdAt)
        : entry.soldAt
          ? FormatDate(entry.soldAt)
          : "",
  },
  { header: "Change (crt)", value: (entry) => entry.quantityCartons },
  {
    header: "Balance after (crt)",
    value: (entry) => entry.balanceAfterCartons,
  },
  { header: "Note", value: (entry) => entry.note ?? "" },
  { header: "By", value: (entry) => entry.createdByName ?? "" },
];

type ChangeDate = {
  run: (entryId: string, receivedDate: string) => Promise<unknown>;
  isPending: boolean;
};

// `canChangeDate` (stock:accept): accepted rows get a button to correct
// the day the stock came in.
export function StockLedger({
  productId,
  canChangeDate,
}: {
  productId: string;
  canChangeDate: boolean;
}) {
  const pager = usePagination();
  const { data: result, isLoading } = useProductLedger(productId, pager.params);
  const changeReceivedDate = useChangeStockReceivedDate();
  const columns = BuildColumns(
    canChangeDate
      ? {
          run: (entryId, receivedDate) =>
            changeReceivedDate.mutateAsync({
              productId,
              entryId,
              receivedDate,
            }),
          isPending: changeReceivedDate.isPending,
        }
      : null,
  );

  if (isLoading) {
    return <TableSkeleton columns={columns.length} />;
  }

  return (
    <div className="flex flex-col gap-3">
      <div className="flex justify-end">
        <ExportMenu
          filename="stock-history"
          title="Stock history"
          columns={exportColumns}
          rows={() =>
            FetchProductLedger(productId, { pageSize: MAX_PAGE_SIZE }).then(
              (result) => result.data,
            )
          }
        />
      </div>
      <DataTable
        columns={columns}
        data={result?.data ?? []}
        getRowKey={(entry) => entry.id}
        emptyMessage="No stock movements yet."
        pagination={pager.Bind(result?.pagination)}
      />
    </div>
  );
}
