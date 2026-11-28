"use client";

import type * as React from "react";
import { useState } from "react";
import { ChartLegend } from "./chart-panel";
import { BuildLinearScale } from "./chart-scale";
import {
  BAND_Y_AXIS_PX,
  type BandPoint,
  BandXLabels,
  StackedBarChart,
  type StackSeries,
} from "./stacked-bar-chart";

export interface SmallMultiplePanel {
  key: string;
  title: string;
  color: string;
  values: number[];
  format: (value: number) => string;
  axisFormat?: (value: number) => string;
  // Header readout when nothing is hovered (e.g. the window's total).
  idleReadout: string;
  // Draw as stacked columns by these series instead of a line.
  stack?: { series: StackSeries[]; values: Record<string, number>[] };
  // Control shown at the right of the panel header (e.g. a toggle).
  action?: React.ReactNode;
}

const PANEL_HEIGHT = 96;

// Synced small multiples: one panel per measure, each on its own value
// axis (never a dual axis — dataviz), all sharing one band x-axis and one
// hover crosshair. Each panel's header reads out its value at the
// hovered point, so one hover answers every measure at once. Arrow keys
// move the crosshair when the chart has focus.
export function SmallMultiples({
  points,
  panels,
}: {
  points: BandPoint[];
  panels: SmallMultiplePanel[];
}) {
  const [hoverIndex, setHoverIndex] = useState<number | null>(null);
  const hovered = hoverIndex !== null ? points[hoverIndex] : null;

  function HandleKey(event: React.KeyboardEvent) {
    // Only when the group itself has focus — a control inside a panel
    // (the packet toggle) keeps its own arrow keys.
    if (event.target !== event.currentTarget) return;
    if (event.key !== "ArrowLeft" && event.key !== "ArrowRight") return;
    event.preventDefault();
    const step = event.key === "ArrowLeft" ? -1 : 1;
    setHoverIndex((index) =>
      Math.max(0, Math.min(points.length - 1, (index ?? points.length) + step)),
    );
  }

  return (
    // biome-ignore lint/a11y/useSemanticElements: a focusable chart group, not a form fieldset
    <div
      role="group"
      aria-label="Use the left and right arrow keys to step through periods"
      // biome-ignore lint/a11y/noNoninteractiveTabindex: focus lets the arrow keys move the shared crosshair
      tabIndex={0}
      className="flex flex-col gap-4 rounded-lg outline-none focus-visible:ring-2 focus-visible:ring-ring"
      onKeyDown={HandleKey}
      onBlur={() => setHoverIndex(null)}
    >
      <div className="text-xs text-muted-foreground" aria-live="polite">
        {hovered ? hovered.label : "Hover a period (or use ← →) to compare."}
      </div>
      {panels.map((panel, panelIndex) => {
        const isLast = panelIndex === panels.length - 1;
        const readout =
          hoverIndex !== null
            ? panel.format(panel.values[hoverIndex] ?? 0)
            : panel.idleReadout;
        return (
          <div key={panel.key} className="flex flex-col gap-1">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="flex items-center gap-1.5 text-sm font-medium">
                <span
                  className="h-0.5 w-3 rounded-full"
                  style={{ backgroundColor: panel.color }}
                />
                {panel.title}
                <span className="font-semibold tabular-nums">{readout}</span>
              </span>
              {panel.action}
            </div>
            {panel.stack ? (
              <>
                {panel.stack.series.length >= 2 && (
                  <ChartLegend items={panel.stack.series} />
                )}
                <StackedBarChart
                  points={points}
                  series={panel.stack.series}
                  values={panel.stack.values}
                  height={PANEL_HEIGHT}
                  format={panel.format}
                  axisFormat={panel.axisFormat}
                  hoverIndex={hoverIndex}
                  onHoverIndex={setHoverIndex}
                  showLegend={false}
                  showXLabels={isLast}
                />
              </>
            ) : (
              <LinePanel
                points={points}
                panel={panel}
                hoverIndex={hoverIndex}
                onHoverIndex={setHoverIndex}
                showXLabels={isLast}
              />
            )}
          </div>
        );
      })}
    </div>
  );
}

function LinePanel({
  points,
  panel,
  hoverIndex,
  onHoverIndex,
  showXLabels,
}: {
  points: BandPoint[];
  panel: SmallMultiplePanel;
  hoverIndex: number | null;
  onHoverIndex: (index: number | null) => void;
  showXLabels: boolean;
}) {
  const count = Math.max(1, points.length);
  const scale = BuildLinearScale(panel.values, { tickCount: 2 });
  const isEmpty = panel.values.every((value) => value === 0);
  const yAt = (value: number) =>
    PANEL_HEIGHT - scale.toFraction(value) * PANEL_HEIGHT;
  // Band centers, the same x the stacked panels use.
  const path = panel.values
    .map(
      (value, index) =>
        `${index === 0 ? "M" : "L"}${index + 0.5},${yAt(value).toFixed(2)}`,
    )
    .join(" ");
  const axisFormat = panel.axisFormat ?? panel.format;

  return (
    <div className="flex pt-2">
      <div
        className="relative shrink-0 text-[11px] text-muted-foreground tabular-nums"
        style={{ width: BAND_Y_AXIS_PX, height: PANEL_HEIGHT }}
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
        <div className="relative" style={{ height: PANEL_HEIGHT }}>
          <svg
            viewBox={`0 0 ${count} ${PANEL_HEIGHT}`}
            preserveAspectRatio="none"
            className="absolute inset-0 h-full w-full overflow-visible"
            aria-hidden="true"
          >
            {scale.ticks.map((tick) => (
              <line
                key={tick}
                x1={0}
                x2={count}
                y1={yAt(tick)}
                y2={yAt(tick)}
                className={tick === 0 ? "stroke-border" : "stroke-border/60"}
                strokeWidth={1}
                vectorEffect="non-scaling-stroke"
              />
            ))}
            {/* A 10% wash under the line (dataviz area fill). */}
            <path
              d={`${path} L${count - 0.5},${PANEL_HEIGHT} L0.5,${PANEL_HEIGHT} Z`}
              fill={panel.color}
              fillOpacity={0.1}
            />
            <path
              d={path}
              fill="none"
              stroke={panel.color}
              strokeWidth={2}
              strokeLinecap="round"
              strokeLinejoin="round"
              vectorEffect="non-scaling-stroke"
            />
            {hoverIndex !== null && (
              <line
                x1={hoverIndex + 0.5}
                x2={hoverIndex + 0.5}
                y1={0}
                y2={PANEL_HEIGHT}
                className="stroke-muted-foreground"
                strokeWidth={1}
                vectorEffect="non-scaling-stroke"
              />
            )}
          </svg>
          {hoverIndex !== null && (
            <span
              className="pointer-events-none absolute size-2 -translate-x-1/2 -translate-y-1/2 rounded-full ring-2 ring-card"
              style={{
                left: `${((hoverIndex + 0.5) / count) * 100}%`,
                top: yAt(panel.values[hoverIndex] ?? 0),
                backgroundColor: panel.color,
              }}
            />
          )}
          <div className="absolute inset-0 flex">
            {points.map((point, index) => (
              // biome-ignore lint/a11y/noStaticElementInteractions: pointer hover; keyboard uses the arrow keys on the group
              <div
                key={point.key}
                className="h-full flex-1"
                onMouseEnter={() => onHoverIndex(index)}
                onMouseLeave={() => onHoverIndex(null)}
              />
            ))}
          </div>
        </div>
        {showXLabels && <BandXLabels points={points} />}
      </div>
    </div>
  );
}
