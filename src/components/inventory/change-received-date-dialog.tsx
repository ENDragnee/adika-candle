"use client";

import { CalendarBlankIcon } from "@phosphor-icons/react";
import { type FormEvent, useState } from "react";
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
import { BusinessDateKey } from "@/lib/business-time";
import { FormatDate } from "@/lib/format";
import { ReceivedDateField } from "./received-date-field";

// Corrects the day accepted stock or a delivery came in, or (kind
// "sold") the day a sale was made. Shared by the stock and material
// histories, the recent-receipts lists and the sale details. Only the
// date changes; the quantity and balances stay as recorded.
export function ChangeReceivedDateDialog({
  itemLabel,
  receivedAt,
  onSubmit,
  isPending,
  kind = "received",
}: {
  // "5 crt of Marel" — what was received (or sold).
  itemLabel: string;
  // The entry's current received (or sold) day: receivedAt / soldAt, or
  // createdAt.
  receivedAt: string;
  onSubmit: (receivedDate: string) => Promise<unknown>;
  isPending: boolean;
  kind?: "received" | "sold";
}) {
  const word = kind === "sold" ? "sold" : "received";
  const current = BusinessDateKey(new Date(receivedAt));
  const [open, setOpen] = useState(false);
  const [date, setDate] = useState(current);

  function ChangeOpen(next: boolean) {
    if (next) setDate(current);
    setOpen(next);
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    await onSubmit(date);
    setOpen(false);
  }

  return (
    <Dialog open={open} onOpenChange={ChangeOpen}>
      <DialogTrigger asChild>
        <Button
          variant="ghost"
          size="icon-sm"
          aria-label={`Change the ${word} date of ${itemLabel}`}
          title={`Change ${word} date`}
        >
          <CalendarBlankIcon />
        </Button>
      </DialogTrigger>
      <DialogContent>
        <form onSubmit={handleSubmit} className="flex flex-col gap-4">
          <DialogHeader>
            <DialogTitle>Change {word} date</DialogTitle>
            <DialogDescription>
              {itemLabel}, now dated {FormatDate(receivedAt)}. Only the date
              changes — the quantity and balances stay as recorded.
            </DialogDescription>
          </DialogHeader>
          <ReceivedDateField
            id={`change-${word}-date`}
            value={date}
            onChange={setDate}
            kind={kind}
          />
          <DialogFooter>
            <Button
              type="submit"
              loading={isPending}
              disabled={isPending || !date || date === current}
            >
              Save date
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

// A history row's received day, with the change-date button when the
// viewer may correct it. `entry.receivedAt` is null on entries made
// before received dates existed: they came in when they were recorded.
export function ReceivedDateCell({
  entry,
  itemLabel,
  onChange,
  isPending,
}: {
  entry: { receivedAt: string | null; createdAt: string };
  itemLabel: string;
  // Omitted when the viewer can't change it.
  onChange?: (receivedDate: string) => Promise<unknown>;
  isPending?: boolean;
}) {
  const receivedAt = entry.receivedAt ?? entry.createdAt;
  return (
    <span className="inline-flex items-center gap-1">
      {FormatDate(receivedAt)}
      {onChange && (
        <ChangeReceivedDateDialog
          itemLabel={itemLabel}
          receivedAt={receivedAt}
          onSubmit={onChange}
          isPending={isPending ?? false}
        />
      )}
    </span>
  );
}
