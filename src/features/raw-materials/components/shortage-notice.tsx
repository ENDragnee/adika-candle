"use client";

import { WarningOctagonIcon } from "@phosphor-icons/react";
import { isAxiosError } from "axios";
import { FormatMaterialQuantity } from "../material-units";
import type {
  MaterialShortage,
  ShortageCode,
} from "../server/material-shortage";

export interface ShortageInfo {
  code: ShortageCode;
  shortages: MaterialShortage[];
}

// The API's hard block on material balances: 409 INSUFFICIENT_PACKAGING
// (Record Sale, restore) or INSUFFICIENT_WAX (Accept Stock), with the
// short materials in `shortages`. Null for any other error.
export function ReadShortage(error: unknown): ShortageInfo | null {
  if (!isAxiosError(error) || error.response?.status !== 409) return null;
  const data = error.response.data as {
    code?: string;
    shortages?: MaterialShortage[];
  };
  if (
    (data.code === "INSUFFICIENT_PACKAGING" ||
      data.code === "INSUFFICIENT_WAX") &&
    Array.isArray(data.shortages)
  ) {
    return { code: data.code, shortages: data.shortages };
  }
  return null;
}

const COPY: Record<ShortageCode, { title: string; hint: string }> = {
  INSUFFICIENT_PACKAGING: {
    title: "Not enough packaging for this sale",
    hint: "Record the carton or packet delivery under Materials first, or sell less.",
  },
  INSUFFICIENT_WAX: {
    title: "Not enough wax to accept this stock",
    hint: "Record the wax delivery under Materials first, or accept fewer cartons.",
  },
};

// Shown inside the dialog in place of a toast: which material is short
// and by how much. Nothing overrides it (unlike the oversell prompt).
export function ShortageNotice({ info }: { info: ShortageInfo }) {
  const copy = COPY[info.code];
  return (
    <div
      role="alert"
      className="flex flex-col gap-2 rounded-lg border p-3 text-sm"
      style={{
        borderColor:
          "color-mix(in oklab, var(--color-status-critical) 60%, transparent)",
        backgroundColor:
          "color-mix(in oklab, var(--color-status-critical) 10%, transparent)",
      }}
    >
      <p className="flex items-center gap-1.5 font-medium">
        <WarningOctagonIcon
          weight="fill"
          className="size-4 shrink-0"
          style={{ color: "var(--color-status-critical)" }}
        />
        {copy.title}
      </p>
      <ul className="flex flex-col gap-1">
        {info.shortages.map((shortage) => (
          <li key={shortage.materialId} className="flex flex-col">
            <span className="font-medium">{shortage.materialName}</span>
            <span className="text-muted-foreground tabular-nums">
              {FormatMaterialQuantity(shortage.available, shortage.kind)} on
              hand, {FormatMaterialQuantity(shortage.needed, shortage.kind)}{" "}
              needed —{" "}
              <span className="font-medium text-foreground">
                {FormatMaterialQuantity(shortage.short, shortage.kind)} short
              </span>
            </span>
          </li>
        ))}
      </ul>
      <p className="text-muted-foreground">{copy.hint}</p>
    </div>
  );
}
