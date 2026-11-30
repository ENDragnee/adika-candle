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
import { DefaultPackagingName, type PackagingKind } from "@/lib/packing";
import { MAX_PAGE_SIZE } from "@/lib/pagination";
import { cn } from "@/lib/utils";
import type { PackagingChoice } from "../validators/product.schema";

// Which carton or packet a product uses. Defaults to a new one of its
// own, named after the product; switching to "existing" shares one
// another product already uses (e.g. Marel Normal and Marel Plus both in
// "Marel pkt"). Used by Create product and the product page's
// "Change carton" / "Change packet".
export type PackagingDraft = {
  mode: "NEW" | "EXISTING";
  name: string;
  materialId: string;
};

export const NEW_PACKAGING_DRAFT: PackagingDraft = {
  mode: "NEW",
  name: "",
  materialId: "",
};

export function ToPackagingChoice(
  kind: PackagingKind,
  draft: PackagingDraft,
  productName: string,
): PackagingChoice {
  return draft.mode === "EXISTING"
    ? { mode: "EXISTING", materialId: draft.materialId }
    : {
        mode: "NEW",
        name: draft.name.trim() || DefaultPackagingName(kind, productName),
      };
}

export function IsPackagingDraftReady(draft: PackagingDraft): boolean {
  return draft.mode === "NEW" || Boolean(draft.materialId);
}

const COPY: Record<
  PackagingKind,
  {
    noun: string;
    title: string;
    unit: string;
    example: string;
  }
> = {
  CARTON: {
    noun: "carton",
    title: "Carton",
    unit: "crt",
    example: "Marel crt",
  },
  PACKET: {
    noun: "packet",
    title: "Packet",
    unit: "pkt",
    example: "Marel pkt",
  },
};

export function PackagingPicker({
  kind,
  value,
  onChange,
  productName,
  currentMaterialId,
}: {
  kind: PackagingKind;
  value: PackagingDraft;
  onChange: (draft: PackagingDraft) => void;
  productName: string;
  // The one the product already uses, left out of "existing".
  currentMaterialId?: string;
}) {
  const copy = COPY[kind];
  const { data: materialsResult, isLoading } = useRawMaterials({
    kind,
    pageSize: MAX_PAGE_SIZE,
  });
  const materials =
    materialsResult?.data.filter(
      (material) => material.isActive && material.id !== currentMaterialId,
    ) ?? [];
  const defaultName = productName.trim()
    ? DefaultPackagingName(kind, productName)
    : `e.g. ${copy.example}`;
  const modes = [
    { value: "NEW", label: `New ${copy.noun} for this product` },
    { value: "EXISTING", label: `Use an existing ${copy.noun}` },
  ] as const;
  const nameId = `${copy.noun}-name`;

  return (
    <fieldset className="flex flex-col gap-2">
      <legend className="mb-1 text-sm font-medium">{copy.title}</legend>
      <div className="grid grid-cols-1 gap-1 rounded-lg border border-border p-0.5 sm:grid-cols-2">
        {modes.map((mode) => (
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
              name={`${copy.noun}-mode`}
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
          <label htmlFor={nameId} className="text-xs text-muted-foreground">
            {copy.title} name
          </label>
          <Input
            id={nameId}
            placeholder={defaultName}
            value={value.name}
            onChange={(event) =>
              onChange({ ...value, name: event.target.value })
            }
            maxLength={120}
          />
          <p className="text-xs text-muted-foreground">
            Added to Materials with 0 {copy.unit} on hand. Record a delivery to
            stock it.
          </p>
        </div>
      ) : (
        <div className="flex flex-col gap-1">
          <Select
            value={value.materialId}
            onValueChange={(materialId) => onChange({ ...value, materialId })}
            disabled={isLoading}
          >
            <SelectTrigger
              aria-label={`Existing ${copy.noun}`}
              className="w-full"
            >
              <SelectValue placeholder={`Pick a ${copy.noun}`} />
            </SelectTrigger>
            <SelectContent>
              {materials.map((material) => (
                <SelectItem key={material.id} value={material.id}>
                  {material.name}
                  {material.usedBy.length > 0 && (
                    <span className="text-muted-foreground">
                      {" "}
                      — used by{" "}
                      {material.usedBy
                        .map((product) => product.name)
                        .join(", ")}
                    </span>
                  )}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
          {!isLoading && materials.length === 0 && (
            <p className="text-xs text-muted-foreground">
              No other {copy.noun}s yet — make a new one instead.
            </p>
          )}
        </div>
      )}
    </fieldset>
  );
}
