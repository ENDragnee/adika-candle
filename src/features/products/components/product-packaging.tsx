"use client";

import { PackageIcon } from "@phosphor-icons/react";
import Link from "next/link";
import { type FormEvent, useState } from "react";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { useRawMaterialBalances } from "@/features/raw-materials/hooks/use-raw-materials";
import { FormatMaterialQuantity } from "@/features/raw-materials/material-units";
import type { PackagingKind } from "@/lib/packing";
import { cn } from "@/lib/utils";
import { useUpdateProduct } from "../hooks/use-products";
import type { ProductDTO } from "../validators/product.schema";
import {
  IsPackagingDraftReady,
  NEW_PACKAGING_DRAFT,
  type PackagingDraft,
  PackagingPicker,
  ToPackagingChoice,
} from "./packaging-picker";

const NOUN: Record<PackagingKind, string> = {
  CARTON: "carton",
  PACKET: "packet",
};

function MaterialOf(product: ProductDTO, kind: PackagingKind) {
  return kind === "CARTON" ? product.cartonMaterial : product.packetMaterial;
}

function ChangePackagingDialog({
  kind,
  product,
  open,
  onOpenChange,
}: {
  kind: PackagingKind;
  product: ProductDTO;
  open: boolean;
  onOpenChange: (open: boolean) => void;
}) {
  const noun = NOUN[kind];
  const updateProduct = useUpdateProduct(product.id);
  const [draft, setDraft] = useState<PackagingDraft>({
    ...NEW_PACKAGING_DRAFT,
    mode: "EXISTING",
  });

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const choice = ToPackagingChoice(kind, draft, product.name);
    await updateProduct.mutateAsync(
      kind === "CARTON" ? { carton: choice } : { packet: choice },
    );
    setDraft({ ...NEW_PACKAGING_DRAFT, mode: "EXISTING" });
    onOpenChange(false);
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent>
        <form onSubmit={handleSubmit} className="flex flex-col gap-4">
          <DialogHeader>
            <DialogTitle>Change {noun}</DialogTitle>
            <DialogDescription>
              Pick the {noun} {product.name} is sold in from now on. Past sales
              keep the {noun} they used.
            </DialogDescription>
          </DialogHeader>
          <PackagingPicker
            kind={kind}
            value={draft}
            onChange={setDraft}
            productName={product.name}
            currentMaterialId={MaterialOf(product, kind)?.id}
          />
          <DialogFooter>
            <Button
              type="button"
              variant="ghost"
              onClick={() => onOpenChange(false)}
            >
              Cancel
            </Button>
            <Button
              type="submit"
              loading={updateProduct.isPending}
              disabled={
                updateProduct.isPending || !IsPackagingDraftReady(draft)
              }
            >
              Save {noun}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

// One packaging material with what's on hand, or a note when the product
// has none set yet.
function PackagingLine({
  kind,
  product,
}: {
  kind: PackagingKind;
  product: ProductDTO;
}) {
  const material = MaterialOf(product, kind);
  const { data: result } = useRawMaterialBalances(
    { materialId: material?.id },
    { enabled: Boolean(material) },
  );
  const balance = material ? result?.data[0] : undefined;
  const label = kind === "CARTON" ? "Carton" : "Packet";

  if (!material) {
    return (
      <p className="text-sm text-muted-foreground">
        No {NOUN[kind]} yet — sales won't use up any {NOUN[kind]}s until one is
        set.
      </p>
    );
  }
  return (
    <div className="flex items-baseline justify-between gap-3">
      <div className="flex min-w-0 flex-col">
        <span className="text-xs text-muted-foreground">{label}</span>
        <Link
          href={`/manager/materials/${material.id}`}
          className="truncate text-sm font-medium underline-offset-4 hover:underline"
        >
          {material.name}
        </Link>
      </div>
      <span
        className={cn(
          "text-sm font-semibold tabular-nums",
          Number(balance?.quantityKg ?? 0) < 0 && "text-destructive",
        )}
      >
        {balance ? FormatMaterialQuantity(balance.quantityKg, kind) : "—"}
      </span>
    </div>
  );
}

// The product's packaging: its own carton and packet, with what's on hand
// of each. Every sale uses them up — 1 crt + 30 pkt per whole carton, 1
// pkt per loose packet.
export function ProductPackaging({
  product,
  canManage,
}: {
  product: ProductDTO;
  canManage: boolean;
}) {
  const [changing, setChanging] = useState<PackagingKind | null>(null);

  return (
    <Card size="sm" className="w-full max-w-sm">
      <CardContent className="flex flex-col gap-3">
        <div className="flex items-center gap-2">
          <PackageIcon className="size-4 text-muted-foreground" />
          <span className="text-sm font-medium">Packaging</span>
        </div>
        <PackagingLine kind="CARTON" product={product} />
        <PackagingLine kind="PACKET" product={product} />
        <p className="text-xs text-muted-foreground">
          Each whole carton sold uses 1 crt and 30 pkt; a loose packet uses 1
          pkt.
        </p>
        {canManage && (
          <div className="flex flex-wrap gap-2">
            {(["CARTON", "PACKET"] as const).map((kind) => (
              <Button
                key={kind}
                size="sm"
                variant="outline"
                onClick={() => setChanging(kind)}
              >
                {MaterialOf(product, kind) ? "Change" : "Set"} {NOUN[kind]}
              </Button>
            ))}
          </div>
        )}
      </CardContent>
      {canManage &&
        (["CARTON", "PACKET"] as const).map((kind) => (
          <ChangePackagingDialog
            key={kind}
            kind={kind}
            product={product}
            open={changing === kind}
            onOpenChange={(open) => setChanging(open ? kind : null)}
          />
        ))}
    </Card>
  );
}
