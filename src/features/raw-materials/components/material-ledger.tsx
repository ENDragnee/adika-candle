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
import { MAX_PAGE_SIZE } from "@/lib/pagination";
import { usePagination } from "@/lib/use-pagination";
import {
  useChangeMaterialReceivedDate,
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

function BuildColumns(
  kind: RawMaterialKind,
  changeDate: ChangeDate | null,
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
        <span className="font-medium tabular-nums">
          {FormatMaterialQuantity(
            MaterialEntryDelta(entry.type, entry.quantityKg),
            kind,
            { signed: true },
          )}
        </span>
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
      cell: (entry) => entry.note ?? "—",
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
    { header: "By", value: (entry) => entry.createdByName ?? "" },
  ];
}

// `canChangeDate` (raw-material:record or :manage): delivery rows get a
// button to correct the day they arrived. Wax used by accepted stock shows
// that stock's received day and moves with it.
export function MaterialLedger({
  materialId,
  kind,
  canChangeDate,
}: {
  materialId: string;
  kind: RawMaterialKind;
  canChangeDate: boolean;
}) {
  const pager = usePagination();
  const { data: result, isLoading } = useMaterialLedger(
    materialId,
    pager.params,
  );
  const changeReceivedDate = useChangeMaterialReceivedDate();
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
            FetchMaterialLedger(materialId, { pageSize: MAX_PAGE_SIZE }).then(
              (result) => result.data,
            )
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
