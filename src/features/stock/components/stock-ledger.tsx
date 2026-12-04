"use client";

import { ReceivedDateCell } from "@/components/inventory/change-received-date-dialog";
import {
  CorrectableQuantityCell,
  CorrectQuantityDialog,
} from "@/components/inventory/correct-quantity-dialog";
import type { CorrectionBalanceInput } from "@/components/inventory/correction-balance";
import {
  DataTable,
  type DataTableColumn,
  TableSkeleton,
} from "@/components/ui/data-table";
import { ExportMenu } from "@/components/ui/export-menu";
import { ToneBadge } from "@/components/ui/tone-badge";
import type { ExportColumn } from "@/lib/export/export-column";
import { FetchAllPages } from "@/lib/fetch-all-pages";
import { FormatDate, FormatDateTime } from "@/lib/format";
import { FormatPacking, FormatPackingBreakdown } from "@/lib/packing";
import type { CorrectQuantityInput } from "@/lib/schemas/quantity-correction.schema";
import { usePagination } from "@/lib/use-pagination";
import { cn } from "@/lib/utils";
import {
  useChangeStockReceivedDate,
  useCorrectStockQuantity,
  useProductLedger,
} from "../hooks/use-stock";
import { STOCK_ENTRY_META } from "../labels";
import { FetchProductLedger } from "../services/stock.service";
import type { StockLedgerEntryDTO } from "../validators/stock.schema";

function BuildColumns(
  changeDate: ChangeDate | null,
  correct: Correct | null,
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
      cell: (entry) =>
        entry.type === "ACCEPT" ? (
          <CorrectableQuantityCell
            text={FormatPacking(entry.quantityCartons, "CARTON", {
              signed: true,
            })}
            original={
              entry.originalQuantityCartons
                ? FormatPacking(entry.originalQuantityCartons, "CARTON")
                : null
            }
            correctionReason={entry.correctionReason}
            dialog={
              correct && (
                <CorrectQuantityDialog
                  itemLabel={`Stock received ${FormatDate(entry.receivedAt ?? entry.createdAt)}`}
                  current={Number(entry.quantityCartons)}
                  unit={{ short: "crt", whole: false }}
                  format={(value, options) =>
                    FormatPacking(value, "CARTON", options)
                  }
                  extraNote="The wax it used is corrected too."
                  balance={correct.balance}
                  onSubmit={(input) => correct.run(entry.id, input)}
                  isPending={correct.isPending}
                />
              )
            }
          />
        ) : (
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
          {entry.correctionReason && (
            <span className="text-xs">Corrected: {entry.correctionReason}</span>
          )}
          {!entry.note && !entry.correctionReason && "—"}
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
  {
    header: "First entered (crt)",
    value: (entry) => entry.originalQuantityCartons ?? "",
  },
  { header: "Correction", value: (entry) => entry.correctionReason ?? "" },
  { header: "By", value: (entry) => entry.createdByName ?? "" },
];

type ChangeDate = {
  run: (entryId: string, receivedDate: string) => Promise<unknown>;
  isPending: boolean;
};

type Correct = {
  run: (entryId: string, input: CorrectQuantityInput) => Promise<unknown>;
  isPending: boolean;
  // On hand now, for the dialog's below-zero warning.
  balance?: CorrectionBalanceInput;
};

// `canChangeDate` (stock:accept): accepted rows get a button to correct
// the day the stock came in. `canCorrect` (stock:adjust): they also get a
// button to fix a mistyped quantity; `balance` (on hand now, in crt)
// lets it warn when the fix leaves stock below 0.
export function StockLedger({
  productId,
  canChangeDate,
  canCorrect = false,
  balance,
}: {
  productId: string;
  canChangeDate: boolean;
  canCorrect?: boolean;
  balance?: CorrectionBalanceInput;
}) {
  const pager = usePagination();
  const { data: result, isLoading } = useProductLedger(productId, pager.params);
  const changeReceivedDate = useChangeStockReceivedDate();
  const correctQuantity = useCorrectStockQuantity();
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
    canCorrect
      ? {
          run: (entryId, input) =>
            correctQuantity.mutateAsync({ productId, entryId, input }),
          isPending: correctQuantity.isPending,
          balance,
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
            FetchAllPages((page) => FetchProductLedger(productId, page))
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
