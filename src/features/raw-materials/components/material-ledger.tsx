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
import type { CorrectQuantityInput } from "@/lib/schemas/quantity-correction.schema";
import { usePagination } from "@/lib/use-pagination";
import {
  useChangeMaterialReceivedDate,
  useCorrectMaterialReceipt,
  useMaterialLedger,
} from "../hooks/use-material-activity";
import { MATERIAL_ENTRY_META, MaterialEntryDelta } from "../labels";
import {
  FormatMaterialQuantity,
  MATERIAL_KIND_META,
  type RawMaterialKind,
} from "../material-units";
import { FetchMaterialLedger } from "../services/raw-material.service";
import type { RawMaterialLedgerEntryDTO } from "../validators/raw-material.schema";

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

function BuildColumns(
  kind: RawMaterialKind,
  changeDate: ChangeDate | null,
  correct: Correct | null,
): DataTableColumn<RawMaterialLedgerEntryDTO>[] {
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
        <ToneBadge tone={MATERIAL_ENTRY_META[entry.type].tone}>
          {MATERIAL_ENTRY_META[entry.type].label}
        </ToneBadge>
      ),
    },
    {
      key: "received",
      header: "Received / sold on",
      cell: (entry) =>
        entry.type === "RECEIVED" ? (
          <ReceivedDateCell
            entry={entry}
            itemLabel={FormatMaterialQuantity(entry.quantityKg, kind)}
            onChange={
              changeDate
                ? (receivedDate) => changeDate.run(entry.id, receivedDate)
                : undefined
            }
            isPending={changeDate?.isPending}
          />
        ) : entry.receivedAt || entry.soldAt ? (
          FormatDate(entry.receivedAt ?? entry.soldAt)
        ) : (
          "—"
        ),
    },
    {
      key: "change",
      header: "Change",
      cell: (entry) => (
        <CorrectableQuantityCell
          text={FormatMaterialQuantity(
            MaterialEntryDelta(entry.type, entry.quantityKg),
            kind,
            { signed: true },
          )}
          original={
            entry.originalQuantityKg
              ? FormatMaterialQuantity(entry.originalQuantityKg, kind)
              : null
          }
          correctionReason={entry.correctionReason}
          dialog={
            correct &&
            entry.type === "RECEIVED" && (
              <CorrectQuantityDialog
                itemLabel={`Delivery received ${FormatDate(entry.receivedAt ?? entry.createdAt)}`}
                current={Number(entry.quantityKg)}
                unit={{
                  short: MATERIAL_KIND_META[kind].unit,
                  whole: kind !== "GENERAL",
                }}
                format={(value, options) =>
                  FormatMaterialQuantity(value, kind, options)
                }
                balance={correct.balance}
                belowZero="refuse"
                onSubmit={(input) => correct.run(entry.id, input)}
                isPending={correct.isPending}
              />
            )
          }
        />
      ),
      className: "text-right",
    },
    {
      key: "balance",
      header: "Balance after",
      cell: (entry) => FormatMaterialQuantity(entry.balanceAfterKg, kind),
      className: "text-right tabular-nums",
    },
    {
      key: "note",
      header: "Note",
      cell: (entry) => (
        <span className="flex flex-col">
          {entry.note && <span>{entry.note}</span>}
          {entry.correctionReason && (
            <span className="text-xs">Corrected: {entry.correctionReason}</span>
          )}
          {!entry.note && !entry.correctionReason && "—"}
        </span>
      ),
      className: "max-w-72 whitespace-normal text-muted-foreground",
    },
    {
      key: "by",
      header: "By",
      cell: (entry) => entry.createdByName ?? "—",
      className: "text-muted-foreground",
    },
  ];
}

function BuildExportColumns(
  kind: RawMaterialKind,
): ExportColumn<RawMaterialLedgerEntryDTO>[] {
  const unit = MATERIAL_KIND_META[kind].unit;
  return [
    { header: "Recorded", value: (entry) => FormatDateTime(entry.createdAt) },
    {
      header: "What happened",
      value: (entry) => MATERIAL_ENTRY_META[entry.type].label,
    },
    {
      header: "Received / sold on",
      value: (entry) =>
        entry.type === "RECEIVED" || entry.receivedAt || entry.soldAt
          ? FormatDate(entry.receivedAt ?? entry.soldAt ?? entry.createdAt)
          : "",
    },
    {
      header: `Change (${unit})`,
      value: (entry) =>
        String(MaterialEntryDelta(entry.type, entry.quantityKg)),
    },
    {
      header: `Balance after (${unit})`,
      value: (entry) => entry.balanceAfterKg,
    },
    { header: "Note", value: (entry) => entry.note ?? "" },
    {
      header: `First entered (${unit})`,
      value: (entry) => entry.originalQuantityKg ?? "",
    },
    { header: "Correction", value: (entry) => entry.correctionReason ?? "" },
    { header: "By", value: (entry) => entry.createdByName ?? "" },
  ];
}

// `canChangeDate` (raw-material:record or :manage): delivery rows get a
// button to correct the day they arrived. Wax used by accepted stock shows
// that stock's received day and moves with it. `canCorrect`
// (stock:adjust): delivery rows also get a button to fix a mistyped
// quantity; wax used by corrected stock shows what was first entered.
export function MaterialLedger({
  materialId,
  kind,
  canChangeDate,
  canCorrect = false,
  balance,
}: {
  materialId: string;
  kind: RawMaterialKind;
  canChangeDate: boolean;
  canCorrect?: boolean;
  // On hand now, in the material's unit: the correct dialog says before
  // saving when a delivery can't be lowered that far.
  balance?: CorrectionBalanceInput;
}) {
  const pager = usePagination();
  const { data: result, isLoading } = useMaterialLedger(
    materialId,
    pager.params,
  );
  const changeReceivedDate = useChangeMaterialReceivedDate();
  const correctQuantity = useCorrectMaterialReceipt();
  const columns = BuildColumns(
    kind,
    canChangeDate
      ? {
          run: (entryId, receivedDate) =>
            changeReceivedDate.mutateAsync({
              materialId,
              entryId,
              receivedDate,
            }),
          isPending: changeReceivedDate.isPending,
        }
      : null,
    canCorrect
      ? {
          run: (entryId, input) =>
            correctQuantity.mutateAsync({ materialId, entryId, input }),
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
          filename="material-ledger"
          title="Raw material ledger"
          columns={BuildExportColumns(kind)}
          rows={() =>
            FetchAllPages((page) => FetchMaterialLedger(materialId, page))
          }
        />
      </div>
      <DataTable
        columns={columns}
        data={result?.data ?? []}
        getRowKey={(entry) => entry.id}
        emptyMessage="No activity recorded yet."
        pagination={pager.Bind(result?.pagination)}
      />
    </div>
  );
}
