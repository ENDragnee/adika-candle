"use client";

import { type FormEvent, useState } from "react";
import { ReceivedDateField } from "@/components/inventory/received-date-field";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { MAX_PAGE_SIZE } from "@/lib/pagination";
import { TodayDateKey } from "@/lib/received-date";
import { useRecordMaterialActivity } from "../hooks/use-material-activity";
import { useRawMaterials } from "../hooks/use-raw-materials";
import {
  MATERIAL_KIND_META,
  RAW_MATERIAL_KINDS,
  type RawMaterialKind,
} from "../material-units";

// One tab per kind, so wax, crt and pkt never share one list and a
// "Marel crt" can't be picked by mistake for "Marel pkt".
const KIND_TAB: Record<RawMaterialKind, { label: string; pick: string }> = {
  GENERAL: { label: "Materials (kg)", pick: "Select a material" },
  CARTON: { label: "crt", pick: "Select a crt" },
  PACKET: { label: "pkt", pick: "Select a pkt" },
};

export function RecordActivityForm({ onSuccess }: { onSuccess: () => void }) {
  const { data: materialsResult, isLoading: materialsLoading } =
    useRawMaterials({ pageSize: MAX_PAGE_SIZE });
  const activeMaterials =
    materialsResult?.data.filter((material) => material.isActive) ?? [];
  // Only kinds that have an active material get a tab.
  const kinds = RAW_MATERIAL_KINDS.filter((kind) =>
    activeMaterials.some((material) => material.kind === kind),
  );

  const [chosenKind, setChosenKind] = useState<RawMaterialKind | null>(null);
  const kind =
    chosenKind && kinds.includes(chosenKind) ? chosenKind : (kinds[0] ?? null);
  const options = activeMaterials.filter((material) => material.kind === kind);

  const [materialId, setMaterialId] = useState("");
  const [quantity, setQuantity] = useState("");
  const [note, setNote] = useState("");
  const [receivedDate, setReceivedDate] = useState(() => TodayDateKey());
  const recordActivity = useRecordMaterialActivity();
  const selected = options.find((material) => material.id === materialId);
  const meta = MATERIAL_KIND_META[kind ?? "GENERAL"];

  function ChangeKind(next: string) {
    setChosenKind(next as RawMaterialKind);
    setMaterialId("");
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!selected) return;

    await recordActivity.mutateAsync({
      materialId: selected.id,
      input: {
        type: "RECEIVED",
        quantityKg: Number(quantity),
        note: note.trim() ? note.trim() : undefined,
        receivedDate,
      },
    });

    setQuantity("");
    setNote("");
    setReceivedDate(TodayDateKey());
    onSuccess();
  }

  return (
    <form onSubmit={handleSubmit} className="flex flex-col gap-3">
      {kinds.length > 1 && kind && (
        <Tabs value={kind} onValueChange={ChangeKind}>
          <TabsList aria-label="Kind of material">
            {kinds.map((value) => (
              <TabsTrigger key={value} value={value}>
                {KIND_TAB[value].label}
              </TabsTrigger>
            ))}
          </TabsList>
        </Tabs>
      )}
      <div className="flex flex-col gap-1">
        <label htmlFor="activity-material" className="text-sm font-medium">
          {kind ? MATERIAL_KIND_META[kind].label : "Material"}
        </label>
        <Select
          // Remount per tab so the trigger drops the old pick.
          key={kind ?? "none"}
          value={materialId}
          onValueChange={setMaterialId}
          disabled={materialsLoading || options.length === 0}
        >
          <SelectTrigger id="activity-material" className="w-full">
            <SelectValue placeholder={KIND_TAB[kind ?? "GENERAL"].pick} />
          </SelectTrigger>
          <SelectContent>
            {options.map((material) => (
              <SelectItem key={material.id} value={material.id}>
                {material.name}
              </SelectItem>
            ))}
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
        {kind && kind !== "GENERAL"
          ? `Counted in whole ${meta.unitLabel}. Sales use packaging up automatically: each whole crt sold takes 1 crt and 30 pkt, a loose pkt takes 1 pkt.`
          : "Wax used in production is taken off automatically when stock is accepted (7 kg per Normal crt, 8.5 kg per Plus crt)."}
      </p>
      <ReceivedDateField
        id="activity-received"
        value={receivedDate}
        onChange={setReceivedDate}
      />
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
          !selected ||
          !receivedDate
        }
      >
        {recordActivity.isPending ? "Recording…" : "Record receipt"}
      </Button>
    </form>
  );
}
