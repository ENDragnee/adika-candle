"use client";

import { type FormEvent, useState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  Select,
  SelectContent,
  SelectGroup,
  SelectItem,
  SelectLabel,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { MAX_PAGE_SIZE } from "@/lib/pagination";
import { useRecordMaterialActivity } from "../hooks/use-material-activity";
import { useRawMaterials } from "../hooks/use-raw-materials";
import { MATERIAL_KIND_META } from "../material-units";

export function RecordActivityForm({ onSuccess }: { onSuccess: () => void }) {
  const { data: materialsResult, isLoading: materialsLoading } =
    useRawMaterials({ pageSize: MAX_PAGE_SIZE });
  const activeMaterials =
    materialsResult?.data.filter((material) => material.isActive) ?? [];
  const general = activeMaterials.filter(
    (material) => material.kind === "GENERAL",
  );
  const packaging = activeMaterials.filter(
    (material) => material.kind !== "GENERAL",
  );

  const [materialId, setMaterialId] = useState("");
  const [quantity, setQuantity] = useState("");
  const [note, setNote] = useState("");
  const recordActivity = useRecordMaterialActivity();
  const selected = activeMaterials.find(
    (material) => material.id === materialId,
  );
  const meta = MATERIAL_KIND_META[selected?.kind ?? "GENERAL"];

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();

    await recordActivity.mutateAsync({
      materialId,
      input: {
        type: "RECEIVED",
        quantityKg: Number(quantity),
        note: note.trim() ? note.trim() : undefined,
      },
    });

    setQuantity("");
    setNote("");
    onSuccess();
  }

  return (
    <form onSubmit={handleSubmit} className="flex flex-col gap-3">
      <div className="flex flex-col gap-1">
        <label htmlFor="activity-material" className="text-sm font-medium">
          Material
        </label>
        <Select
          value={materialId}
          onValueChange={setMaterialId}
          disabled={materialsLoading}
        >
          <SelectTrigger id="activity-material" className="w-full">
            <SelectValue placeholder="Select a material" />
          </SelectTrigger>
          <SelectContent>
            {general.length > 0 && (
              <SelectGroup>
                <SelectLabel>Raw materials (kg)</SelectLabel>
                {general.map((material) => (
                  <SelectItem key={material.id} value={material.id}>
                    {material.name}
                  </SelectItem>
                ))}
              </SelectGroup>
            )}
            {packaging.length > 0 && (
              <SelectGroup>
                <SelectLabel>Packaging (crt / pkt)</SelectLabel>
                {packaging.map((material) => (
                  <SelectItem key={material.id} value={material.id}>
                    {material.name}
                  </SelectItem>
                ))}
              </SelectGroup>
            )}
          </SelectContent>
        </Select>
      </div>
      <div className="flex flex-col gap-1">
        <label htmlFor="activity-quantity" className="text-sm font-medium">
          Quantity received ({meta.unit})
        </label>
        <Input
          id="activity-quantity"
          type="number"
          step={meta.whole ? "1" : "any"}
          min="0"
          inputMode={meta.whole ? "numeric" : "decimal"}
          value={quantity}
          onChange={(event) => setQuantity(event.target.value)}
          required
        />
      </div>
      <p className="text-xs text-muted-foreground">
        {selected && selected.kind !== "GENERAL"
          ? `Counted in whole ${meta.unitLabel}. Sales use packaging up automatically: each whole carton sold takes 1 crt and 30 pkt, a loose packet takes 1 pkt.`
          : "Wax used in production is taken off automatically when stock is accepted (7 kg per Normal carton, 8.5 kg per Plus carton)."}
      </p>
      <div className="flex flex-col gap-1">
        <label htmlFor="activity-note" className="text-sm font-medium">
          Note (optional)
        </label>
        <Input
          id="activity-note"
          value={note}
          onChange={(event) => setNote(event.target.value)}
        />
      </div>
      {!materialsLoading && activeMaterials.length === 0 && (
        <p className="text-sm text-muted-foreground">
          No active raw materials yet — ask a Manager to add one under Settings.
        </p>
      )}
      <Button
        loading={recordActivity.isPending}
        type="submit"
        disabled={
          recordActivity.isPending ||
          materialsLoading ||
          activeMaterials.length === 0 ||
          !materialId
        }
      >
        {recordActivity.isPending ? "Recording…" : "Record receipt"}
      </Button>
    </form>
  );
}
