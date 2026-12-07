"use client";

import Link from "next/link";
import { ChangeReceivedDateDialog } from "@/components/inventory/change-received-date-dialog";
import { useHasPermission } from "@/components/providers/permissions-provider";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { ToneBadge } from "@/components/ui/tone-badge";
import { PRICE_PERMISSION } from "@/features/products/price-access";
import { useSaleUnitMode } from "@/lib/feature-flags/use-flags";
import {
  FormatDate,
  FormatDateTime,
  FormatMoney,
  FormatPercent,
} from "@/lib/format";
import { FormatPackingBreakdown, FormatSaleQuantity } from "@/lib/packing";
import { useChangeSoldDate } from "../hooks/use-sales";
import { PAYMENT_TYPE_META, SaleUnitPriceLabel } from "../labels";
import type { SaleDTO } from "../validators/sale.schema";

function Row({
  label,
  children,
}: {
  label: string;
  children: React.ReactNode;
}) {
  return (
    <div className="flex justify-between gap-4 border-b border-border py-2 last:border-b-0">
      <dt className="text-muted-foreground">{label}</dt>
      <dd className="text-right">{children}</dd>
    </div>
  );
}

// Everything recorded about one sale, including the snapshots taken at
// the time (unit ratio, price, cost) and, if voided, who voided it and why.
export function SaleDetailsDialog({
  sale,
  open,
  onOpenChange,
  linkBase,
  canSeeCost,
  canChangeDate = false,
}: {
  sale: SaleDTO;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  // sale:create, on a live sale outside a closed period: shows the
  // change-sold-date button.
  canChangeDate?: boolean;
  // "/manager" or "/inventory" — where product/customer links point.
  linkBase: string;
  // product:cost. Without it the API sends no cost, and Profit is hidden.
  canSeeCost: boolean;
}) {
  const mode = useSaleUnitMode();
  // product:price. Without it the API sends no price or total, and both
  // rows are hidden (the Inventory Manager sells by quantity only).
  const canSeePrice = useHasPermission(PRICE_PERMISSION);
  const changeSoldDate = useChangeSoldDate(sale.id);
  const soldAt = sale.soldAt ?? sale.createdAt;
  const quantity = FormatSaleQuantity(sale, mode);
  const breakdown = FormatPackingBreakdown(sale.cartons);
  const cost =
    sale.costPerKgAtSale === null
      ? null
      : Number(sale.costPerKgAtSale) * Number(sale.quantityKg);
  const profit = cost === null ? null : Number(sale.totalAmount) - cost;

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            Sale {sale.referenceCode}
            {sale.voidedAt && <ToneBadge tone="critical">Voided</ToneBadge>}
          </DialogTitle>
          <DialogDescription>
            Recorded {FormatDateTime(sale.createdAt)}
            {sale.createdByName && ` by ${sale.createdByName}`}
          </DialogDescription>
        </DialogHeader>
        {sale.voidedAt && (
          <div className="rounded-lg bg-muted/60 p-3 text-sm">
            <p className="font-medium">
              Voided {FormatDateTime(sale.voidedAt)}
              {sale.voidedByName && ` by ${sale.voidedByName}`}
            </p>
            <p className="text-muted-foreground">{sale.voidReason}</p>
          </div>
        )}
        <dl className="text-sm">
          <Row label="Sold on">
            <span className="inline-flex items-center gap-1">
              {FormatDate(soldAt)}
              {canChangeDate && !sale.voidedAt && (
                <ChangeReceivedDateDialog
                  kind="sold"
                  itemLabel={`sale ${sale.referenceCode}`}
                  receivedAt={soldAt}
                  onSubmit={(soldDate) => changeSoldDate.mutateAsync(soldDate)}
                  isPending={changeSoldDate.isPending}
                />
              )}
            </span>
          </Row>
          <Row label="Product">
            {linkBase === "/manager" ? (
              <Link
                href={`/manager/products/${sale.productId}`}
                className="underline-offset-4 hover:underline"
              >
                {sale.productName}
              </Link>
            ) : (
              sale.productName
            )}
          </Row>
          <Row label="Customer">
            {sale.customerId ? (
              <Link
                href={`${linkBase}/customers/${sale.customerId}`}
                className="underline-offset-4 hover:underline"
              >
                {sale.customerName}
              </Link>
            ) : (
              "Walk-in"
            )}
          </Row>
          <Row label="Quantity">
            {quantity}
            {breakdown !== quantity && (
              <span className="text-muted-foreground"> ({breakdown})</span>
            )}
          </Row>
          {canSeePrice && (
            <Row label="Price at sale">
              {SaleUnitPriceLabel(sale)}
              {sale.inputUnitName === "PACKET" && (
                <span className="text-muted-foreground">
                  {" "}
                  ({FormatMoney(sale.pricePerCarton)} / crt)
                </span>
              )}
            </Row>
          )}
          <Row label="Payment">{PAYMENT_TYPE_META[sale.paymentType].label}</Row>
          {canSeePrice && (
            <Row label="Total">
              <span className="font-semibold">
                {FormatMoney(sale.totalAmount)}
              </span>
            </Row>
          )}
          {canSeeCost && canSeePrice && (
            <Row label="Profit">
              {profit === null ? (
                <span className="text-muted-foreground">No cost on record</span>
              ) : (
                `${FormatMoney(profit)} (${FormatPercent((profit / Number(sale.totalAmount)) * 100)})`
              )}
            </Row>
          )}
        </dl>
      </DialogContent>
    </Dialog>
  );
}
