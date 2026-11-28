"use client";

import { useState } from "react";
import { MOTION } from "@/components/motion/motion-tokens";
import { ChartLegend, ChartTooltip } from "./chart-panel";
import { BuildLinearScale, XLabelIndices } from "./chart-scale";
import { StackSegments } from "./material-chart-math";

export interface BandPoint {
  key: string;
  label: string;
}

export interface StackSeries {
  key: string;
  label: string;
  color: string;
}

export const BAND_Y_AXIS_PX = 48;
// Surface gap between stacked segments (dataviz: 2px, never a stroke).
const SEGMENT_GAP_PX = 2;
const MAX_BAR_PX = 24;

// Hand-built stacked column chart on a band x-scale (one slot per
// point, the bar centered in it) — the same x positions SmallMultiples'
// line panels use, so a stacked panel lines up with the lines above it.
// Hover can be controlled (shared crosshair) or left to the chart.
export function StackedBarChart({
  points,
  series,
  values,
  height = 140,
  format,
  axisFormat = format,
  hoverIndex: controlledIndex,
  onHoverIndex,
  showLegend = true,
  showXLabels = true,
}: {
  points: BandPoint[];
  series: StackSeries[];
  // One record per point: series key → value.
  values: Record<string, number>[];
  height?: number;
  format: (value: number) => string;
  axisFormat?: (value: number) => string;
  hoverIndex?: number | null;
  onHoverIndex?: (index: number | null) => void;
  showLegend?: boolean;
  showXLabels?: boolean;
}) {
  const [ownIndex, setOwnIndex] = useState<number | null>(null);
  const hoverIndex = controlledIndex !== undefined ? controlledIndex : ownIndex;
  const SetHover = (index: number | null) => {
    setOwnIndex(index);
    onHoverIndex?.(index);
  };

  const stacks = values.map((record) =>
    StackSegments(
      series.map((item) => ({ key: item.key, value: record[item.key] ?? 0 })),
    ),
  );
  const totals = stacks.map((stack) => stack.at(-1)?.to ?? 0);
  const scale = BuildLinearScale(totals, { tickCount: 3 });
  const isEmpty = totals.every((total) => total === 0);
  const labelIndices = new Set(XLabelIndices(points.length, 4));
  const hovered = hoverIndex !== null ? points[hoverIndex] : null;
  const slotPercent = 100 / Math.max(1, points.length);

  return (
    <div className="flex flex-col gap-2">
      {showLegend && series.length >= 2 && <ChartLegend items={series} />}
      <div className="flex pt-2">
        <div
          className="relative shrink-0 text-[11px] text-muted-foreground tabular-nums"
          style={{ width: BAND_Y_AXIS_PX, height }}
          aria-hidden="true"
        >
          {(isEmpty ? [] : scale.ticks).map((tick) => (
            <span
              key={tick}
              className="absolute right-2 translate-y-1/2"
              style={{ bottom: `${scale.toFraction(tick) * 100}%` }}
            >
              {axisFormat(tick)}
            </span>
          ))}
        </div>
        <div className="relative min-w-0 flex-1">
          <div className="relative" style={{ height }}>
            {scale.ticks.map((tick) => (
              <div
                key={tick}
                className={
                  tick === 0
                    ? "absolute inset-x-0 h-px bg-border"
                    : "absolute inset-x-0 h-px bg-border/60"
                }
                style={{ bottom: `${scale.toFraction(tick) * 100}%` }}
              />
            ))}
            {isEmpty && (
              <div className="absolute inset-0 flex items-center justify-center text-sm text-muted-foreground">
                No packets used in this window.
              </div>
            )}
            <div className="absolute inset-0 flex">
              {points.map((point, index) => (
                // biome-ignore lint/a11y/noStaticElementInteractions: pointer hover convenience; the chart has a text summary and a table view
                <div
                  key={point.key}
                  className="relative h-full flex-1"
                  style={{
                    backgroundColor:
                      hoverIndex === index
                        ? "color-mix(in oklab, var(--color-muted-foreground) 10%, transparent)"
                        : undefined,
                  }}
                  onMouseEnter={() => SetHover(index)}
                  onMouseLeave={() => SetHover(null)}
                >
                  <div
                    className="absolute inset-y-0 left-1/2 -translate-x-1/2"
                    style={{ width: `min(${MAX_BAR_PX}px, 70%)` }}
                  >
                    {stacks[index].map((segment, segmentIndex) => {
                      const color =
                        series.find((item) => item.key === segment.key)
                          ?.color ?? "var(--color-muted-foreground)";
                      const isTop =
                        segmentIndex ===
                        stacks[index].findLastIndex(
                          (candidate) => candidate.to > candidate.from,
                        );
                      const gap = segment.from > 0 ? SEGMENT_GAP_PX : 0;
                      const pixels =
                        (scale.toFraction(segment.to) -
                          scale.toFraction(segment.from)) *
                          height -
                        gap;
                      if (pixels <= 0) return null;
                      return (
                        <div
                          key={segment.key}
                          className={
                            isTop
                              ? "absolute inset-x-0 rounded-t-[4px]"
                              : "absolute inset-x-0"
                          }
                          style={{
                            bottom:
                              scale.toFraction(segment.from) * height + gap,
                            height: pixels,
                            backgroundColor: color,
                            transition: `height ${MOTION.updateMs}ms ${MOTION.easeOut}, bottom ${MOTION.updateMs}ms ${MOTION.easeOut}`,
                          }}
                        />
                      );
                    })}
                  </div>
                </div>
              ))}
            </div>
            {hovered && hoverIndex !== null && (
              <ChartTooltip
                title={hovered.label}
                className="top-0 -translate-x-1/2 -translate-y-full"
                style={{
                  left: `clamp(4rem, ${(hoverIndex + 0.5) * slotPercent}%, calc(100% - 4rem))`,
                }}
                rows={[
                  ...series
                    .filter((item) => (values[hoverIndex][item.key] ?? 0) !== 0)
                    .map((item) => ({
                      key: item.key,
                      label: item.label,
                      value: format(values[hoverIndex][item.key] ?? 0),
                      color: item.color,
                    })),
                  {
                    key: "__total",
                    label: "Total",
                    value: format(totals[hoverIndex]),
                  },
                ]}
              />
            )}
          </div>
          {showXLabels && (
            <BandXLabels points={points} labelIndices={labelIndices} />
          )}
        </div>
      </div>
    </div>
  );
}

// X labels under a band chart, centered on their slot (first/last
// anchored to the edge so they don't overflow).
export function BandXLabels({
  points,
  labelIndices = new Set(XLabelIndices(points.length, 4)),
}: {
  points: BandPoint[];
  labelIndices?: Set<number>;
}) {
  const slotPercent = 100 / Math.max(1, points.length);
  return (
    <div
      className="relative mt-1.5 h-4 text-[11px] text-muted-foreground"
      aria-hidden="true"
    >
      {points.map((point, index) =>
        labelIndices.has(index) ? (
          <span
            key={point.key}
            className="absolute top-0 whitespace-nowrap"
            style={
              index === 0
                ? { left: 0 }
                : index === points.length - 1
                  ? { right: 0 }
                  : {
                      left: `${(index + 0.5) * slotPercent}%`,
                      transform: "translateX(-50%)",
                    }
            }
          >
            {point.label}
          </span>
        ) : null,
      )}
    </div>
  );
}
