"use client";

import { PencilSimpleIcon, WarningIcon } from "@phosphor-icons/react";
import { type FormEvent, type ReactNode, useState } from "react";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import type { CorrectQuantityInput } from "@/lib/schemas/quantity-correction.schema";
import {
  CorrectionBalanceAfter,
  type CorrectionBalanceInput,
} from "./correction-balance";

// Correcting a mistyped quantity (2026-12-04), shared by accepted stock
// and material deliveries in the Manager's histories. The entry itself
// takes the right figure and every balance after it moves by the
// difference, so reports count what really came in. Unlike a stock count,
// nothing is added to the history: the row shows what was first entered.
export interface QuantityUnit {
  // "crt", "pkt" or "kg".
  short: string;
  // Packaging is counted in whole pieces.
  whole: boolean;
}

export function CorrectQuantityDialog({
  itemLabel,
  current,
  unit,
  format,
  extraNote,
  balance,
  belowZero = "warn",
  onSubmit,
  isPending,
}: {
  // "Marel, received 3 Dec 2026" — which entry is being corrected.
  itemLabel: string;
  // The quantity recorded now, in `unit`.
  current: number;
  unit: QuantityUnit;
  format: (value: number, options?: { signed?: boolean }) => string;
  // What else moves with it, e.g. the wax accepted stock used.
  extraNote?: string;
  // On hand now, in `unit`, with the item's name ("Marel"), when the
  // page has it loaded: the dialog then says before saving when the
  // figure typed takes the balance below 0.
  balance?: CorrectionBalanceInput;
  // Below 0: "warn" for accepted stock (it saves: the sales after it
  // really happened), "refuse" for a material delivery (the server
  // answers MATERIAL_ALREADY_USED; a stock count is the right fix).
  belowZero?: "warn" | "refuse";
  onSubmit: (input: CorrectQuantityInput) => Promise<unknown>;
  isPending: boolean;
}) {
  const [open, setOpen] = useState(false);
  const [quantity, setQuantity] = useState("");
  const [reason, setReason] = useState("");

  function ChangeOpen(next: boolean) {
    if (next) {
      setQuantity(String(current));
      setReason("");
    }
    setOpen(next);
  }

  const value = quantity === "" ? null : Number(quantity);
  const valid =
    value !== null &&
    Number.isFinite(value) &&
    value >= 0 &&
    (!unit.whole || Number.isInteger(value));
  const difference = valid && value !== null ? value - current : null;
  const changed = difference !== null && Math.abs(difference) > 1e-9;
  const outcome = valid
    ? CorrectionBalanceAfter(balance?.quantity, current, value)
    : null;
  const goesBelowZero = changed && outcome?.belowZero === true;
  const refused = goesBelowZero && belowZero === "refuse";

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!valid || value === null || refused) return;
    await onSubmit({ quantity: value, reason: reason.trim() });
    setOpen(false);
  }

  return (
    <Dialog open={open} onOpenChange={ChangeOpen}>
      <DialogTrigger asChild>
        <Button
          variant="ghost"
          size="icon-sm"
          aria-label={`Correct the quantity of ${itemLabel}`}
          title="Correct quantity"
        >
          <PencilSimpleIcon />
        </Button>
      </DialogTrigger>
      <DialogContent>
        <form onSubmit={handleSubmit} className="flex flex-col gap-4">
          <DialogHeader>
            <DialogTitle>Correct quantity</DialogTitle>
            <DialogDescription>
              {itemLabel}, recorded as {format(current)}. Use this when the
              number was typed wrong: the entry is fixed and every balance after
              it moves by the difference.
              {extraNote ? ` ${extraNote}` : ""} For a shelf that doesn&apos;t
              match, record a stock count instead.
            </DialogDescription>
          </DialogHeader>
          <div className="flex flex-col gap-1.5">
            <label htmlFor="correct-quantity" className="text-sm font-medium">
              Right quantity ({unit.short})
            </label>
            <Input
              id="correct-quantity"
              type="number"
              step={unit.whole ? "1" : "any"}
              min="0"
              inputMode={unit.whole ? "numeric" : "decimal"}
              value={quantity}
              onChange={(event) => setQuantity(event.target.value)}
              required
            />
            {difference !== null && changed && (
              <p className="text-xs text-muted-foreground">
                Balance change: {format(difference, { signed: true })}
              </p>
            )}
            {goesBelowZero && balance && outcome && difference !== null && (
              <p
                role="alert"
                className={
                  refused
                    ? "flex items-start gap-1.5 text-xs text-destructive"
                    : "flex items-start gap-1.5 text-xs text-foreground"
                }
              >
                <WarningIcon
                  aria-hidden
                  weight="fill"
                  className="mt-px size-3.5 shrink-0"
                  style={
                    refused
                      ? undefined
                      : { color: "var(--color-status-warning)" }
                  }
                />
                {refused
                  ? `Only ${format(balance.quantity)} of ${balance.itemName} is left, so this delivery can't be lowered by ${format(-difference)}. Record a stock count if the shelf disagrees.`
                  : `This leaves ${balance.itemName} at ${format(outcome.after)}: some was already sold. Save anyway?`}
              </p>
            )}
            {quantity !== "" && !valid && (
              <p className="text-xs text-destructive">
                {unit.whole
                  ? `Enter a whole number of ${unit.short}, 0 or more`
                  : "Enter 0 or more"}
              </p>
            )}
          </div>
          <div className="flex flex-col gap-1.5">
            <label htmlFor="correct-reason" className="text-sm font-medium">
              What was wrong
            </label>
            <Input
              id="correct-reason"
              placeholder="e.g. Typed 50 instead of 5"
              value={reason}
              onChange={(event) => setReason(event.target.value)}
              maxLength={500}
              required
            />
          </div>
          <DialogFooter>
            <Button
              type="button"
              variant="ghost"
              onClick={() => setOpen(false)}
            >
              Cancel
            </Button>
            <Button
              type="submit"
              loading={isPending}
              disabled={
                isPending ||
                !valid ||
                !changed ||
                refused ||
                reason.trim().length < 3
              }
            >
              {goesBelowZero && !refused ? "Save anyway" : "Save correction"}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

// A history row's quantity: the corrected figure, with "first entered as
// …" under it once it has been corrected (the reason on hover), and the
// correct button when the viewer may fix it. `showReason` prints the
// reason under it too, for whoever entered the figure (the Inventory
// Manager's receipts) and for phones, where there is no hover.
export function CorrectableQuantityCell({
  text,
  original,
  correctionReason,
  dialog,
  showReason = false,
}: {
  text: string;
  // What was first entered, formatted; null if never corrected.
  original: string | null;
  correctionReason: string | null;
  dialog?: ReactNode;
  showReason?: boolean;
}) {
  return (
    <span className="inline-flex flex-col items-end">
      <span className="inline-flex items-center gap-1">
        <span className="font-medium tabular-nums">{text}</span>
        {dialog}
      </span>
      {original && (
        <span
          className="text-xs text-muted-foreground"
          title={correctionReason ?? undefined}
        >
          Corrected · first entered as {original}
        </span>
      )}
      {original && showReason && correctionReason && (
        <span className="max-w-64 text-right text-xs break-words text-muted-foreground">
          {correctionReason}
        </span>
      )}
    </span>
  );
}
