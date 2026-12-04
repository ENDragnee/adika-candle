"use client";

import Link from "next/link";
import { StockCountDialog } from "@/components/inventory/stock-count-dialog";
import { usePageHeader } from "@/components/shell/use-page-header";
import { Card, CardContent } from "@/components/ui/card";
import { Section } from "@/components/ui/section";
import { CardSkeleton } from "@/components/ui/skeleton";
import { BalanceHistoryChart } from "@/features/analytics/components/balance-history-chart";
import { StockStatusBadge } from "@/features/stock/components/stock-status-badge";
import { NeedsStockAttention } from "@/features/stock/stock-status";
import { FormatDate, FormatRelative } from "@/lib/format";
import { MAX_PAGE_SIZE } from "@/lib/pagination";
import { cn } from "@/lib/utils";
import {
  useMaterialLedger,
  useRecordMaterialCount,
} from "../hooks/use-material-activity";
import {
  useRawMaterial,
  useRawMaterialBalance,
} from "../hooks/use-raw-materials";
import { ClassifyMaterial } from "../material-status";
import { FormatMaterialQuantity, MATERIAL_KIND_META } from "../material-units";
import { MaterialLedger } from "./material-ledger";

export function MaterialDetail({
  materialId,
  canAdjust,
  canChangeDate,
}: {
  materialId: string;
  canAdjust: boolean;
  canChangeDate: boolean;
}) {
  const { data: material } = useRawMaterial(materialId);
  const { data: balance, isLoading } = useRawMaterialBalance(materialId);
  const { data: recent } = useMaterialLedger(materialId, {
    pageSize: MAX_PAGE_SIZE,
  });
  const recordCount = useRecordMaterialCount(materialId);

  usePageHeader({
    title: material?.name ?? null,
    description: material
      ? "Raw material on hand and everything received or used"
      : null,
    parent: { label: "Materials", href: "/manager/materials" },
  });

  if (isLoading || !balance) {
    return (
      <div className="grid grid-cols-2 gap-3">
        <CardSkeleton />
        <CardSkeleton />
      </div>
    );
  }

  const quantity = Number(balance.quantityKg);
  const kind = balance.kind;
  const meta = MATERIAL_KIND_META[kind];
  const status = ClassifyMaterial(
    balance.quantityKg,
    balance.lowStockThreshold,
  );

  return (
    <div className="flex flex-col gap-8">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div className="grid flex-1 grid-cols-2 gap-3 sm:max-w-2xl sm:grid-cols-4">
          <Card size="sm">
            <CardContent className="flex flex-col gap-1">
              <span className="text-xs text-muted-foreground">On hand</span>
              <span
                className={cn(
                  "text-lg font-semibold tabular-nums",
                  quantity < 0 && "text-destructive",
                )}
              >
                {FormatMaterialQuantity(balance.quantityKg, kind)}
              </span>
            </CardContent>
          </Card>
          <Card size="sm">
            <CardContent className="flex flex-col gap-1">
              <span className="text-xs text-muted-foreground">
                Last received
              </span>
              <span className="text-lg font-semibold">
                {balance.lastReceivedAt
                  ? FormatDate(balance.lastReceivedAt)
                  : "Never"}
              </span>
            </CardContent>
          </Card>
          {kind !== "GENERAL" && (
            <Card size="sm">
              <CardContent className="flex flex-col gap-1">
                <span className="text-xs text-muted-foreground">Last sold</span>
                <span className="text-lg font-semibold">
                  {balance.lastSoldAt
                    ? FormatDate(balance.lastSoldAt)
                    : "Never"}
                </span>
              </CardContent>
            </Card>
          )}
          <Card size="sm">
            <CardContent className="flex flex-col gap-1">
              <span className="text-xs text-muted-foreground">
                Last movement
              </span>
              <span className="text-lg font-semibold">
                {balance.updatedAt
                  ? FormatRelative(balance.updatedAt)
                  : "None yet"}
              </span>
            </CardContent>
          </Card>
          <Card size="sm">
            <CardContent className="flex flex-col gap-1">
              <span className="text-xs text-muted-foreground">Alert level</span>
              <span className="text-lg font-semibold tabular-nums">
                {balance.lowStockThreshold === null
                  ? "Not set"
                  : FormatMaterialQuantity(balance.lowStockThreshold, kind)}
              </span>
              {NeedsStockAttention(status) && (
                <span className="self-start">
                  <StockStatusBadge status={status} />
                </span>
              )}
            </CardContent>
          </Card>
        </div>
        {canAdjust && (
          <StockCountDialog
            kind="kg"
            unit={
              kind === "GENERAL"
                ? undefined
                : { short: meta.unit, whole: meta.whole }
            }
            itemName={balance.materialName}
            currentKg={balance.quantityKg}
            onSubmit={(input) => recordCount.mutateAsync(input)}
            isPending={recordCount.isPending}
          />
        )}
      </div>
      {quantity < 0 && (
        <p className="rounded-lg border border-destructive/40 bg-destructive/10 px-3 py-2 text-sm">
          The recorded balance is negative — more was recorded as used than as
          received.{" "}
          {canAdjust
            ? "Record a stock count to correct it."
            : "Ask a Manager to record a stock count."}
        </p>
      )}

      {kind !== "GENERAL" && (
        <Section
          title="Used by"
          description={
            kind === "CARTON"
              ? "Products shipped in this crt. Each whole crt of them sold uses one up automatically."
              : "Products sold in this pkt. Every sale of them uses it up automatically."
          }
        >
          {balance.usedBy.length === 0 ? (
            <p className="text-sm text-muted-foreground">
              No product uses this {kind === "CARTON" ? "crt" : "pkt"} any more.
            </p>
          ) : (
            <ul className="flex flex-wrap gap-2">
              {balance.usedBy.map((product) => (
                <li key={product.id}>
                  <Link
                    href={`/manager/products/${product.id}`}
                    className="inline-flex rounded-md border px-2.5 py-1 text-sm font-medium underline-offset-4 hover:underline"
                  >
                    {product.name}
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </Section>
      )}

      <Section
        title="Balance over time"
        description="On-hand balance after each recent movement."
      >
        <Card>
          <CardContent>
            <BalanceHistoryChart entries={recent?.data ?? []} />
          </CardContent>
        </Card>
      </Section>

      <Section title="History" description="Newest first.">
        <MaterialLedger
          materialId={materialId}
          kind={kind}
          canChangeDate={canChangeDate}
          canCorrect={canAdjust}
          balance={{
            quantity: Number(balance.quantityKg),
            itemName: balance.materialName,
          }}
        />
      </Section>
    </div>
  );
}
