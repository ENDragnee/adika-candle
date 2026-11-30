"use client";

import { type MouseEvent, useRef, useState } from "react";
import { FormatDateKey } from "@/lib/format";
import { ChartTooltip } from "./chart-panel";
import {
  CalendarLayout,
  HEAT_LEVELS,
  HeatLevel,
  TooltipLeft,
} from "./material-chart-math";

export interface HeatDay {
  dateKey: string;
  label: string;
  value: number;
}

const CELL_PX = 12;
const GAP_PX = 2;
const ROW_LABELS = ["Mon", "", "Wed", "", "Fri", "", ""];
// ChartTooltip min-w-32. Rows above this one show the tooltip below the
// cell, so it never runs up over the panel header.
const TIP_PX = 128;
const TIP_BELOW_ROWS = 3;
// Sequential: one hue, light → dark by mixing toward the surface (the
// mix works the same way on the dark surface: little use = near the
// surface, a lot = the full hue).
const HEAT_HUE = "var(--color-chart-series-2)";

export function HeatColor(level: number): string {
  if (level === 0) return "var(--color-muted)";
  const percent = Math.round((level / (HEAT_LEVELS - 1)) * 85 + 15);
  return `color-mix(in oklab, ${HEAT_HUE} ${percent}%, var(--color-card))`;
}

// GitHub-style calendar: one column per week, Monday on top, a cell per
// day shaded by how much was used. Scrolls sideways on a narrow screen.
export function CalendarHeatmap({
  days,
  format,
}: {
  days: HeatDay[];
  format: (value: number) => string;
}) {
  // The tooltip sits outside the sideways scroller (which would clip it),
  // placed from the hovered cell's on-screen box.
  const hostRef = useRef<HTMLDivElement>(null);
  const [hovered, setHovered] = useState<{
    index: number;
    x: number;
    y: number;
    width: number;
  } | null>(null);
  const { cells, columns } = CalendarLayout(days);
  const max = Math.max(0, ...days.map((day) => day.value));
  const step = CELL_PX + GAP_PX;
  // Month name over the first column a month starts in.
  const months = cells.flatMap((cell, index) =>
    index === 0 || cell.item.dateKey.endsWith("-01")
      ? [
          {
            column: cell.column,
            label: FormatDateKey(cell.item.dateKey).split(" ").at(-1) ?? "",
          },
        ]
      : [],
  );
  const hoveredCell = hovered ? cells[hovered.index] : null;

  function Hover(index: number, event: MouseEvent<HTMLDivElement>) {
    const host = hostRef.current?.getBoundingClientRect();
    if (!host) return;
    const cell = event.currentTarget.getBoundingClientRect();
    setHovered({
      index,
      x: cell.left - host.left + CELL_PX / 2,
      y: cell.top - host.top,
      width: host.width,
    });
  }

  return (
    <div ref={hostRef} className="relative flex flex-col gap-2">
      <div className="overflow-x-auto pb-1" onScroll={() => setHovered(null)}>
        <div
          className="relative ml-8"
          style={{ width: columns * step, height: 7 * step + 16 }}
        >
          {months.map((month) => (
            <span
              key={`${month.column}-${month.label}`}
              className="absolute top-0 text-[11px] text-muted-foreground"
              style={{ left: month.column * step }}
              aria-hidden="true"
            >
              {month.label}
            </span>
          ))}
          {ROW_LABELS.map((label, row) =>
            label ? (
              <span
                key={label}
                className="absolute -left-8 text-[11px] leading-3 text-muted-foreground"
                style={{ top: 16 + row * step }}
                aria-hidden="true"
              >
                {label}
              </span>
            ) : null,
          )}
          {cells.map((cell, index) => (
            // biome-ignore lint/a11y/noStaticElementInteractions: pointer hover; the summary and table view carry every day
            <div
              key={cell.item.dateKey}
              className="absolute rounded-[2px]"
              style={{
                left: cell.column * step,
                top: 16 + cell.row * step,
                width: CELL_PX,
                height: CELL_PX,
                backgroundColor: HeatColor(HeatLevel(cell.item.value, max)),
                outline:
                  hovered?.index === index
                    ? "1.5px solid var(--color-foreground)"
                    : undefined,
              }}
              onMouseEnter={(event) => Hover(index, event)}
              onMouseLeave={() => setHovered(null)}
            />
          ))}
        </div>
      </div>
      {hovered && hoveredCell && (
        <ChartTooltip
          title={hoveredCell.item.label}
          className={
            hoveredCell.row < TIP_BELOW_ROWS
              ? "-translate-x-1/2"
              : "-translate-x-1/2 -translate-y-full"
          }
          style={{
            left: TooltipLeft(hovered.x, TIP_PX, hovered.width),
            top:
              hoveredCell.row < TIP_BELOW_ROWS
                ? hovered.y + CELL_PX + 4
                : hovered.y - 4,
          }}
          rows={[
            {
              key: "value",
              label: "Used",
              value: format(hoveredCell.item.value),
            },
          ]}
        />
      )}
      <div
        className="flex items-center gap-1 text-[11px] text-muted-foreground"
        aria-hidden="true"
      >
        Less
        {Array.from({ length: HEAT_LEVELS }, (_, level) => (
          <span
            // biome-ignore lint/suspicious/noArrayIndexKey: fixed legend steps
            key={level}
            className="rounded-[2px]"
            style={{
              width: CELL_PX,
              height: CELL_PX,
              backgroundColor: HeatColor(level),
            }}
          />
        ))}
        More
      </div>
    </div>
  );
}
