"use client";

import { ReceivedDateCell } from "@/components/inventory/change-received-date-dialog";
import { CorrectableQuantityCell } from "@/components/inventory/correct-quantity-dialog";
import {
  DataTable,
  type DataTableColumn,
  TableSkeleton,
} from "@/components/ui/data-table";
import { FormatDateTime } from "@/lib/format";
import { usePagination } from "@/lib/use-pagination";
import {
  useChangeMaterialReceivedDate,
  useMaterialReceipts,
} from "../hooks/use-material-activity";
import { FormatMaterialQuantity } from "../material-units";
import type { MaterialReceiptDTO } from "../validators/raw-material.schema";

// Deliveries across all materials, newest entered first, with the day
// each arrived. The Inventory Manager has no per-material history page,
// so this is where a wrong received date gets corrected.
export function MaterialReceiptList({
  canChangeDate,
}: {
  canChangeDate: boolean;
}) {
  const pager = usePagination();
  const { data: result, isLoading } = useMaterialReceipts(pager.params);
  const changeReceivedDate = useChangeMaterialReceivedDate();

  const columns: DataTableColumn<MaterialReceiptDTO>[] = [
    {
      key: "material",
      header: "Material",
      cell: (entry) => (
        <span className="font-medium">{entry.materialName}</span>
      ),
    },
    {
      key: "quantity",
      header: "Quantity",
      // A Manager's correction shows here too, with why, so whoever
      // entered the figure sees it was changed.
      cell: (entry) => (
        <CorrectableQuantityCell
          text={FormatMaterialQuantity(entry.quantityKg, entry.kind)}
          original={
            entry.originalQuantityKg
              ? FormatMaterialQuantity(entry.originalQuantityKg, entry.kind)
              : null
          }
          correctionReason={entry.correctionReason}
          showReason
        />
      ),
      className: "text-right tabular-nums",
    },
    {
      key: "received",
      header: "Received on",
      cell: (entry) => (
        <ReceivedDateCell
          entry={entry}
          itemLabel={`${FormatMaterialQuantity(entry.quantityKg, entry.kind)} of ${entry.materialName}`}
          onChange={
            canChangeDate
              ? (receivedDate) =>
                  changeReceivedDate.mutateAsync({
                    materialId: entry.materialId,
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
      emptyMessage="No deliveries recorded yet."
      pagination={pager.Bind(result?.pagination)}
    />
  );
}
