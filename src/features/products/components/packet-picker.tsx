"use client";

import { Input } from "@/components/ui/input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { useRawMaterials } from "@/features/raw-materials/hooks/use-raw-materials";
import { DefaultPacketName } from "@/lib/packing";
import { MAX_PAGE_SIZE } from "@/lib/pagination";
import { cn } from "@/lib/utils";
import type { PacketChoice } from "../validators/product.schema";

// Which packet a product is sold in. Defaults to a new packet of its own,
// named after the product; switching to "existing" shares a packet
// another product already uses (e.g. Marel Normal and Marel Plus both in
// "Marel packet"). Used by Create product and the product page's
// "Change packet".
export type PacketDraft = {
  mode: "NEW" | "EXISTING";
  name: string;
  materialId: string;
};

export const NEW_PACKET_DRAFT: PacketDraft = {
  mode: "NEW",
  name: "",
  materialId: "",
};

export function ToPacketChoice(
  draft: PacketDraft,
  productName: string,
): PacketChoice {
  return draft.mode === "EXISTING"
    ? { mode: "EXISTING", materialId: draft.materialId }
    : {
        mode: "NEW",
        name: draft.name.trim() || DefaultPacketName(productName),
      };
}

export function IsPacketDraftReady(draft: PacketDraft): boolean {
  return draft.mode === "NEW" || Boolean(draft.materialId);
}

const MODES = [
  { value: "NEW", label: "New packet for this product" },
  { value: "EXISTING", label: "Use an existing packet" },
] as const;

export function PacketPicker({
  value,
  onChange,
  productName,
  currentMaterialId,
}: {
  value: PacketDraft;
  onChange: (draft: PacketDraft) => void;
  productName: string;
  // The packet the product already uses, left out of "existing".
  currentMaterialId?: string;
}) {
  const { data: packetsResult, isLoading } = useRawMaterials({
    kind: "PACKET",
    pageSize: MAX_PAGE_SIZE,
  });
  const packets =
    packetsResult?.data.filter(
      (packet) => packet.isActive && packet.id !== currentMaterialId,
    ) ?? [];
  const defaultName = productName.trim()
    ? DefaultPacketName(productName)
    : "e.g. Marel packet";

  return (
    <fieldset className="flex flex-col gap-2">
      <legend className="mb-1 text-sm font-medium">Packet</legend>
      <div className="grid grid-cols-1 gap-1 rounded-lg border border-border p-0.5 sm:grid-cols-2">
        {MODES.map((mode) => (
          <label
            key={mode.value}
            className={cn(
              "cursor-pointer rounded-md px-2.5 py-1.5 text-center text-sm transition-colors has-focus-visible:ring-2 has-focus-visible:ring-ring",
              value.mode === mode.value
                ? "bg-muted font-medium text-foreground"
                : "text-muted-foreground hover:text-foreground",
            )}
          >
            <input
              type="radio"
              name="packet-mode"
              value={mode.value}
              checked={value.mode === mode.value}
              onChange={() => onChange({ ...value, mode: mode.value })}
              className="sr-only"
            />
            {mode.label}
          </label>
        ))}
      </div>

      {value.mode === "NEW" ? (
        <div className="flex flex-col gap-1">
          <label
            htmlFor="packet-name"
            className="text-xs text-muted-foreground"
          >
            Packet name
          </label>
          <Input
            id="packet-name"
            placeholder={defaultName}
            value={value.name}
            onChange={(event) =>
              onChange({ ...value, name: event.target.value })
            }
            maxLength={120}
          />
          <p className="text-xs text-muted-foreground">
            Added to Materials with 0 pkt on hand. Record a delivery to stock
            it.
          </p>
        </div>
      ) : (
        <div className="flex flex-col gap-1">
          <Select
            value={value.materialId}
            onValueChange={(materialId) => onChange({ ...value, materialId })}
            disabled={isLoading}
          >
            <SelectTrigger aria-label="Existing packet" className="w-full">
              <SelectValue placeholder="Pick a packet" />
            </SelectTrigger>
            <SelectContent>
              {packets.map((packet) => (
                <SelectItem key={packet.id} value={packet.id}>
                  {packet.name}
                  {packet.usedBy.length > 0 && (
                    <span className="text-muted-foreground">
                      {" "}
                      — used by{" "}
                      {packet.usedBy.map((product) => product.name).join(", ")}
                    </span>
                  )}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
          {!isLoading && packets.length === 0 && (
            <p className="text-xs text-muted-foreground">
              No other packets yet — make a new one instead.
            </p>
          )}
        </div>
      )}
    </fieldset>
  );
}
