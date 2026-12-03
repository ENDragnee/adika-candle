"use client";

import { Input } from "@/components/ui/input";
import { TodayDateKey } from "@/lib/received-date";

// "Received on" for accepting stock and recording a delivery. Today by
// default; an earlier day when it is being entered late (e.g. after the
// Inventory Manager's day off). Future days can't be picked.
export function ReceivedDateField({
  id,
  value,
  onChange,
}: {
  id: string;
  value: string;
  onChange: (value: string) => void;
}) {
  const today = TodayDateKey();
  return (
    <div className="flex flex-col gap-1">
      <label htmlFor={id} className="text-sm font-medium">
        Received on
      </label>
      <Input
        id={id}
        type="date"
        value={value}
        max={today}
        onChange={(event) => onChange(event.target.value)}
        required
      />
      {value && value !== today && (
        <p className="text-xs text-muted-foreground">
          Reports count it on this day, not today.
        </p>
      )}
    </div>
  );
}
