"use client";

import { ReceivedDateCell } from "@/components/inventory/change-received-date-dialog";
import {
  DataTable,
  type DataTableColumn,
  TableSkeleton,
} from "@/components/ui/data-table";
import { FormatDateTime } from "@/lib/format";
import { FormatPacking } from "@/lib/packing";
import { usePagination } from "@/lib/use-pagination";
import {
  useChangeStockReceivedDate,
  useStockReceipts,
} from "../hooks/use-stock";
import type { StockReceiptDTO } from "../validators/stock.schema";

// Stock accepted across all products, newest entered first, with the day
// each came in. The Inventory Manager has no per-product history page,
// so this is where a wrong received date gets corrected.
export function StockReceiptList({
  canChangeDate,
}: {
  canChangeDate: boolean;
}) {
  const pager = usePagination();
  const { data: result, isLoading } = useStockReceipts(pager.params);
  const changeReceivedDate = useChangeStockReceivedDate();

  const columns: DataTableColumn<StockReceiptDTO>[] = [
    {
      key: "product",
      header: "Product",
      cell: (entry) => <span className="font-medium">{entry.productName}</span>,
    },
    {
      key: "quantity",
      header: "crt",
      cell: (entry) => FormatPacking(entry.quantityCartons, "CARTON"),
      className: "text-right tabular-nums",
    },
    {
      key: "received",
      header: "Received on",
      cell: (entry) => (
        <ReceivedDateCell
          entry={entry}
          itemLabel={`${FormatPacking(entry.quantityCartons, "CARTON")} of ${entry.productName}`}
          onChange={
            canChangeDate
              ? (receivedDate) =>
                  changeReceivedDate.mutateAsync({
                    productId: entry.productId,
                    entryId: entry.id,
                    receivedDate,
                  })
              : undefined
          }
          isPending={changeReceivedDate.isPending}
        />
      ),
    },
    {
      key: "recorded",
      header: "Recorded",
      cell: (entry) => FormatDateTime(entry.createdAt),
      className: "text-muted-foreground",
    },
    {
      key: "by",
      header: "By",
      cell: (entry) => entry.createdByName ?? "—",
      className: "text-muted-foreground",
    },
  ];

  if (isLoading) {
    return <TableSkeleton columns={columns.length} />;
  }

  return (
    <DataTable
      columns={columns}
      data={result?.data ?? []}
      getRowKey={(entry) => entry.id}
      emptyMessage="No stock accepted yet."
      pagination={pager.Bind(result?.pagination)}
    />
  );
}
