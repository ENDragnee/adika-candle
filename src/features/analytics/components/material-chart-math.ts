// Pure layout and math behind the material views in Analytics →
// Production (2026-11-28): treemap, waterfall, flow, runway, calendar
// heatmap, stacked bars, sparkline. No React here, so each piece is unit
// tested on its own (__test__/material-chart-math.test.ts).

import { PACKETS_PER_CARTON } from "@/lib/packing";

// ── Runway ────────────────────────────────────────────────────────────

// Under this many days left a material is critical, under the second
// it's a warning. The owner kept the proposed defaults.
export const RUNWAY_CRITICAL_DAYS = 7;
export const RUNWAY_WARN_DAYS = 14;

export type RunwayStatus = "critical" | "warning" | "good" | "idle";

// null days = nothing used in the window, so it doesn't run out.
export function RunwayStatusFor(daysLeft: number | null): RunwayStatus {
  if (daysLeft === null) return "idle";
  if (daysLeft < RUNWAY_CRITICAL_DAYS) return "critical";
  if (daysLeft < RUNWAY_WARN_DAYS) return "warning";
  return "good";
}

// Soonest to run out first; idle (never runs out) last, by name.
export function SortByRunway<
  T extends { daysLeft: number | null; name: string },
>(rows: T[]): T[] {
  return [...rows].sort((a, b) => {
    if (a.daysLeft === null && b.daysLeft === null) {
      return a.name.localeCompare(b.name);
    }
    if (a.daysLeft === null) return 1;
    if (b.daysLeft === null) return -1;
    return a.daysLeft - b.daysLeft || a.name.localeCompare(b.name);
  });
}

// The runway bar's length: days left over a fixed scale, so bars compare
// across rows. Past the scale the bar is full.
export function RunwayFraction(daysLeft: number | null, scaleDays: number) {
  if (daysLeft === null) return 1;
  return Math.max(0, Math.min(1, daysLeft / scaleDays));
}

// ── Packet / carton balance ───────────────────────────────────────────

// How many cartons the packets on hand fill (30 pkt each), against the
// cartons on hand. "short" when there are fewer packets than the
// cartons need.
export function PacketCartonBalance(packets: number, cartons: number) {
  const covers = Math.floor(Math.max(0, packets) / PACKETS_PER_CARTON);
  const status: "short" | "even" | "spare" =
    covers < cartons ? "short" : covers === cartons ? "even" : "spare";
  return { covers, status };
}

// ── Waterfall ─────────────────────────────────────────────────────────

export interface WaterfallStep {
  key: "opening" | "received" | "used" | "count" | "closing";
  label: string;
  kind: "total" | "up" | "down";
  // Where the bar starts and ends on the value axis.
  from: number;
  to: number;
  // The signed change (totals: the value itself).
  value: number;
}

// Opening → +Received → −Used → ±Count → Closing. The count step is left
// out when there was no count correction.
export function WaterfallSteps(row: {
  opening: number;
  received: number;
  used: number;
  adjusted: number;
  closing: number;
}): WaterfallStep[] {
  const steps: WaterfallStep[] = [
    {
      key: "opening",
      label: "Opening",
      kind: "total",
      from: 0,
      to: row.opening,
      value: row.opening,
    },
  ];
  let level = row.opening;
  const Change = (key: WaterfallStep["key"], label: string, value: number) => {
    steps.push({
      key,
      label,
      kind: value >= 0 ? "up" : "down",
      from: level,
      to: level + value,
      value,
    });
    level += value;
  };
  Change("received", "Received", row.received);
  Change("used", "Used", -row.used);
  if (row.adjusted !== 0) Change("count", "Count", row.adjusted);
  steps.push({
    key: "closing",
    label: "Closing",
    kind: "total",
    from: 0,
    to: row.closing,
    value: row.closing,
  });
  return steps;
}

// ── Treemap (squarified) ──────────────────────────────────────────────

export interface Rect {
  x: number;
  y: number;
  width: number;
  height: number;
}

export interface TreemapTile<T> extends Rect {
  item: T;
}

function WorstRatio(areas: number[], side: number): number {
  const sum = areas.reduce((total, area) => total + area, 0);
  const max = Math.max(...areas);
  const min = Math.min(...areas);
  const sideSq = side * side;
  return Math.max((sideSq * max) / (sum * sum), (sum * sum) / (sideSq * min));
}

// Squarified treemap (Bruls, Huizing & van Wijk): lays items out in rows
// along the shorter side, adding to a row while that keeps its worst
// aspect ratio down. Area is proportional to value; items with no value
// are left out. Largest first.
export function Squarify<T>(
  items: T[],
  weightOf: (item: T) => number,
  bounds: Rect,
): TreemapTile<T>[] {
  const positive = items
    .map((item) => ({ item, value: weightOf(item) }))
    .filter((entry) => entry.value > 0)
    .sort((a, b) => b.value - a.value);
  const total = positive.reduce((sum, entry) => sum + entry.value, 0);
  if (total <= 0 || bounds.width <= 0 || bounds.height <= 0) return [];

  const scale = (bounds.width * bounds.height) / total;
  const queue = positive.map((entry) => ({
    item: entry.item,
    area: entry.value * scale,
  }));
  const tiles: TreemapTile<T>[] = [];
  let free = { ...bounds };

  while (queue.length > 0) {
    const side = Math.min(free.width, free.height);
    const row = [queue.shift() as (typeof queue)[number]];
    while (queue.length > 0) {
      const current = row.map((entry) => entry.area);
      const next = [...current, queue[0].area];
      if (WorstRatio(next, side) > WorstRatio(current, side)) break;
      row.push(queue.shift() as (typeof queue)[number]);
    }

    const rowArea = row.reduce((sum, entry) => sum + entry.area, 0);
    if (free.width >= free.height) {
      // Column down the left edge.
      const columnWidth = rowArea / free.height;
      let y = free.y;
      for (const entry of row) {
        const height = entry.area / columnWidth;
        tiles.push({
          item: entry.item,
          x: free.x,
          y,
          width: columnWidth,
          height,
        });
        y += height;
      }
      free = {
        x: free.x + columnWidth,
        y: free.y,
        width: free.width - columnWidth,
        height: free.height,
      };
    } else {
      // Row along the top edge.
      const rowHeight = rowArea / free.width;
      let x = free.x;
      for (const entry of row) {
        const width = entry.area / rowHeight;
        tiles.push({
          item: entry.item,
          x,
          y: free.y,
          width,
          height: rowHeight,
        });
        x += width;
      }
      free = {
        x: free.x,
        y: free.y + rowHeight,
        width: free.width,
        height: free.height - rowHeight,
      };
    }
  }
  return tiles;
}

// ── Flow (two-column Sankey) ──────────────────────────────────────────

export interface FlowLink {
  source: string;
  target: string;
  // Band width, in a common unit (carton equivalents).
  value: number;
}

export interface FlowNodeBox {
  key: string;
  column: 0 | 1;
  y: number;
  height: number;
  value: number;
}

export interface FlowBand extends FlowLink {
  // Top of the band where it leaves the source and enters the target.
  sourceY: number;
  targetY: number;
  thickness: number;
}

// Stacks sources on the left and targets on the right, each node as tall
// as its total, with `gap` between nodes; each link takes its share of
// both ends in order. Heights share one scale, fitted to `height`.
export function FlowLayout(
  links: FlowLink[],
  height: number,
  gap: number,
): { nodes: FlowNodeBox[]; bands: FlowBand[] } {
  const live = links.filter((link) => link.value > 0);
  const order = (column: "source" | "target") => [
    ...new Set(live.map((link) => link[column])),
  ];
  const sources = order("source");
  const targets = order("target");
  const total = (key: string, column: "source" | "target") =>
    live
      .filter((link) => link[column] === key)
      .reduce((sum, link) => sum + link.value, 0);
  const sumSources = sources.reduce(
    (sum, key) => sum + total(key, "source"),
    0,
  );
  const sumTargets = targets.reduce(
    (sum, key) => sum + total(key, "target"),
    0,
  );
  const maxGaps = Math.max(sources.length, targets.length) - 1;
  const usable = Math.max(0, height - Math.max(0, maxGaps) * gap);
  const scale =
    Math.max(sumSources, sumTargets) > 0
      ? usable / Math.max(sumSources, sumTargets)
      : 0;

  const nodes: FlowNodeBox[] = [];
  const cursor = new Map<string, number>();
  const Place = (keys: string[], column: 0 | 1) => {
    let y = 0;
    for (const key of keys) {
      const value = total(key, column === 0 ? "source" : "target");
      nodes.push({ key, column, y, height: value * scale, value });
      cursor.set(`${column}:${key}`, y);
      y += value * scale + gap;
    }
  };
  Place(sources, 0);
  Place(targets, 1);

  const bands = live.map((link) => {
    const thickness = link.value * scale;
    const sourceY = cursor.get(`0:${link.source}`) ?? 0;
    const targetY = cursor.get(`1:${link.target}`) ?? 0;
    cursor.set(`0:${link.source}`, sourceY + thickness);
    cursor.set(`1:${link.target}`, targetY + thickness);
    return { ...link, sourceY, targetY, thickness };
  });
  return { nodes, bands };
}

// SVG path for one band: a ribbon with cubic curves from x0 to x1.
export function FlowBandPath(band: FlowBand, x0: number, x1: number): string {
  const mid = (x0 + x1) / 2;
  const top0 = band.sourceY;
  const top1 = band.targetY;
  const bottom0 = top0 + band.thickness;
  const bottom1 = top1 + band.thickness;
  return [
    `M${x0},${top0}`,
    `C${mid},${top0} ${mid},${top1} ${x1},${top1}`,
    `L${x1},${bottom1}`,
    `C${mid},${bottom1} ${mid},${bottom0} ${x0},${bottom0}`,
    "Z",
  ].join(" ");
}

// ── Calendar heatmap ──────────────────────────────────────────────────

export interface CalendarCell<T> {
  item: T;
  // Week column from the left, weekday row (Mon = 0 … Sun = 6).
  column: number;
  row: number;
}

// "2026-11-11" is a local calendar date, so its weekday is read in UTC
// (no time zone shift).
function WeekdayMondayFirst(dateKey: string): number {
  const day = new Date(`${dateKey}T12:00:00Z`).getUTCDay();
  return (day + 6) % 7;
}

// Lays consecutive days out GitHub-style: one column per week, Monday at
// the top. The first column starts on the first day's weekday.
export function CalendarLayout<T extends { dateKey: string }>(
  days: T[],
): { cells: CalendarCell<T>[]; columns: number } {
  if (days.length === 0) return { cells: [], columns: 0 };
  const offset = WeekdayMondayFirst(days[0].dateKey);
  const cells = days.map((item, index) => ({
    item,
    column: Math.floor((index + offset) / 7),
    row: (index + offset) % 7,
  }));
  return { cells, columns: (cells.at(-1)?.column ?? 0) + 1 };
}

// Sequential bucket 0–4 for a heat cell: 0 = none, then four equal
// steps up to the max. Negative (more voided than sold) reads as none.
export const HEAT_LEVELS = 5;
export function HeatLevel(value: number, max: number): number {
  if (value <= 0 || max <= 0) return 0;
  return Math.min(
    HEAT_LEVELS - 1,
    Math.max(1, Math.ceil((value / max) * (HEAT_LEVELS - 1))),
  );
}

// Center x for a tooltip `tipWidth` wide over `anchor`, kept inside a
// box `boxWidth` wide. A box narrower than the tooltip centers it.
export function TooltipLeft(
  anchor: number,
  tipWidth: number,
  boxWidth: number,
): number {
  const half = tipWidth / 2;
  if (boxWidth <= tipWidth) return boxWidth / 2;
  return Math.min(Math.max(anchor, half), boxWidth - half);
}

// ── Stacked bars ──────────────────────────────────────────────────────

export interface StackSegment {
  key: string;
  value: number;
  from: number;
  to: number;
}

// Cumulative segments for one bar, in the order given. Negative values
// (a bucket with more voided than sold) can't stack, so they're drawn as
// nothing; the table view keeps the real number.
export function StackSegments(
  values: { key: string; value: number }[],
): StackSegment[] {
  let level = 0;
  return values.map(({ key, value }) => {
    const height = Math.max(0, value);
    const segment = { key, value, from: level, to: level + height };
    level += height;
    return segment;
  });
}

// Keeps the first `max − 1` series by total and folds the rest into one
// "Other" series, so a stack never needs more hues than the palette has.
// Series keep their identity (and color) by key, not by rank.
export function FoldSeries(
  totals: { key: string; total: number }[],
  max: number,
): { kept: string[]; folded: string[] } {
  if (totals.length <= max) {
    return { kept: totals.map((series) => series.key), folded: [] };
  }
  const ranked = [...totals].sort((a, b) => b.total - a.total);
  const keep = new Set(ranked.slice(0, max - 1).map((series) => series.key));
  return {
    kept: totals.filter((series) => keep.has(series.key)).map((s) => s.key),
    folded: totals.filter((series) => !keep.has(series.key)).map((s) => s.key),
  };
}

// ── Sparkline ─────────────────────────────────────────────────────────

// Polyline path through `values` across a width × height box (y down).
// Flat data draws along the middle.
export function SparkPath(values: number[], width: number, height: number) {
  if (values.length === 0) return "";
  const min = Math.min(...values);
  const max = Math.max(...values);
  const span = max - min;
  const step = values.length > 1 ? width / (values.length - 1) : 0;
  return values
    .map((value, index) => {
      const x = values.length > 1 ? index * step : width / 2;
      const y =
        span === 0 ? height / 2 : height - ((value - min) / span) * height;
      return `${index === 0 ? "M" : "L"}${x.toFixed(2)},${y.toFixed(2)}`;
    })
    .join(" ");
}
