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
import { cn } from "@/lib/utils";
import { useUpdateProduct } from "../hooks/use-products";
import type { ProductDTO } from "../validators/product.schema";
import {
  IsPacketDraftReady,
  NEW_PACKET_DRAFT,
  type PacketDraft,
  PacketPicker,
  ToPacketChoice,
} from "./packet-picker";

function ChangePacketDialog({
  product,
  open,
  onOpenChange,
}: {
  product: ProductDTO;
  open: boolean;
  onOpenChange: (open: boolean) => void;
}) {
  const updateProduct = useUpdateProduct(product.id);
  const [packet, setPacket] = useState<PacketDraft>({
    ...NEW_PACKET_DRAFT,
    mode: "EXISTING",
  });

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    await updateProduct.mutateAsync({
      packet: ToPacketChoice(packet, product.name),
    });
    setPacket({ ...NEW_PACKET_DRAFT, mode: "EXISTING" });
    onOpenChange(false);
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent>
        <form onSubmit={handleSubmit} className="flex flex-col gap-4">
          <DialogHeader>
            <DialogTitle>Change packet</DialogTitle>
            <DialogDescription>
              Pick the packet {product.name} is sold in from now on. Past sales
              keep the packet they used.
            </DialogDescription>
          </DialogHeader>
          <PacketPicker
            value={packet}
            onChange={setPacket}
            productName={product.name}
            currentMaterialId={product.packetMaterial?.id}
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
              disabled={updateProduct.isPending || !IsPacketDraftReady(packet)}
            >
              Save packet
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

function PackagingLine({
  label,
  name,
  href,
  quantity,
  negative,
}: {
  label: string;
  name: string;
  href: string;
  quantity: string;
  negative: boolean;
}) {
  return (
    <div className="flex items-baseline justify-between gap-3">
      <div className="flex min-w-0 flex-col">
        <span className="text-xs text-muted-foreground">{label}</span>
        <Link
          href={href}
          className="truncate text-sm font-medium underline-offset-4 hover:underline"
        >
          {name}
        </Link>
      </div>
      <span
        className={cn(
          "text-sm font-semibold tabular-nums",
          negative && "text-destructive",
        )}
      >
        {quantity}
      </span>
    </div>
  );
}

// The product's packaging: its packet and the shared carton, with what's
// on hand of each. Every sale uses them up — 1 crt + 30 pkt per whole
// carton, 1 pkt per loose packet.
export function ProductPackaging({
  product,
  canManage,
}: {
  product: ProductDTO;
  canManage: boolean;
}) {
  const [isChangeOpen, setIsChangeOpen] = useState(false);
  const packetId = product.packetMaterial?.id;
  const { data: packetResult } = useRawMaterialBalances(
    { materialId: packetId },
    { enabled: Boolean(packetId) },
  );
  const { data: cartonResult } = useRawMaterialBalances({ kind: "CARTON" });
  const packet = packetId ? packetResult?.data[0] : undefined;
  const carton = cartonResult?.data[0];

  return (
    <Card size="sm" className="w-full max-w-sm">
      <CardContent className="flex flex-col gap-3">
        <div className="flex items-center gap-2">
          <PackageIcon className="size-4 text-muted-foreground" />
          <span className="text-sm font-medium">Packaging</span>
        </div>
        {product.packetMaterial ? (
          <PackagingLine
            label="Packet"
            name={product.packetMaterial.name}
            href={`/manager/materials/${product.packetMaterial.id}`}
            quantity={
              packet ? FormatMaterialQuantity(packet.quantityKg, "PACKET") : "—"
            }
            negative={Number(packet?.quantityKg ?? 0) < 0}
          />
        ) : (
          <p className="text-sm text-muted-foreground">
            No packet yet — sales won't use up any packets until one is set.
          </p>
        )}
        {carton && (
          <PackagingLine
            label="Carton (shared by all products)"
            name={carton.materialName}
            href={`/manager/materials/${carton.materialId}`}
            quantity={FormatMaterialQuantity(carton.quantityKg, "CARTON")}
            negative={Number(carton.quantityKg) < 0}
          />
        )}
        <p className="text-xs text-muted-foreground">
          Each whole carton sold uses 1 crt and 30 pkt; a loose packet uses 1
          pkt.
        </p>
        {canManage && (
          <Button
            size="sm"
            variant="outline"
            className="self-start"
            onClick={() => setIsChangeOpen(true)}
          >
            {product.packetMaterial ? "Change packet" : "Set packet"}
          </Button>
        )}
      </CardContent>
      {canManage && (
        <ChangePacketDialog
          product={product}
          open={isChangeOpen}
          onOpenChange={setIsChangeOpen}
        />
      )}
    </Card>
  );
}
