"use client";

import { cn } from "@/lib/utils";

// A row of mutually exclusive options (radio group styled as one
// control) — same look as PackingUnitToggle. Scrolls sideways on a
// narrow screen instead of wrapping.
export function SegmentedControl<T extends string>({
  name,
  legend,
  options,
  value,
  onChange,
  className,
}: {
  name: string;
  // Screen-reader label for the group.
  legend: string;
  options: readonly { value: T; label: string }[];
  value: T;
  onChange: (value: T) => void;
  className?: string;
}) {
  return (
    <div className={cn("max-w-full overflow-x-auto", className)}>
      <fieldset className="inline-flex items-center rounded-lg border border-border p-0.5">
        <legend className="sr-only">{legend}</legend>
        {options.map((option) => (
          <label
            key={option.value}
            className={cn(
              "cursor-pointer whitespace-nowrap rounded-md px-2.5 py-1 text-sm transition-colors has-focus-visible:ring-2 has-focus-visible:ring-ring",
              value === option.value
                ? "bg-muted font-medium text-foreground"
                : "text-muted-foreground hover:text-foreground",
            )}
          >
            <input
              type="radio"
              name={name}
              value={option.value}
              className="sr-only"
              checked={value === option.value}
              onChange={() => onChange(option.value)}
            />
            {option.label}
          </label>
        ))}
      </fieldset>
    </div>
  );
}
