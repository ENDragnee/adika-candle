"use client";

import { useState } from "react";
import { ChartTooltip } from "./chart-panel";
import { BuildLinearScale } from "./chart-scale";
import type { WaterfallStep } from "./material-chart-math";

export const WATERFALL_COLORS = {
  total: "var(--color-chart-2)",
  up: "var(--color-chart-series-2)",
  down: "var(--color-chart-series-1)",
} as const;

const HEIGHT = 140;

// Hand-built waterfall: totals (opening, closing) stand on the baseline
// in neutral gray, each change floats from the level before it — in
// blue, out amber — with a hairline connecting one step's end to the
// next. Every bar is labeled (at most five, so labels stay sparse).
export function WaterfallChart({
  steps,
  format,
  signedFormat,
}: {
  steps: WaterfallStep[];
  format: (value: number) => string;
  signedFormat: (value: number) => string;
}) {
  const [hovered, setHovered] = useState<number | null>(null);
  const scale = BuildLinearScale(
    steps.flatMap((step) => [step.from, step.to]),
    { tickCount: 3 },
  );
  const Y = (value: number) => scale.toFraction(value) * HEIGHT;
  const slot = 100 / steps.length;

  return (
    <div className="flex flex-col gap-1">
      <div className="relative" style={{ height: HEIGHT + 18 }}>
        <div className="absolute inset-x-0 bottom-0" style={{ height: HEIGHT }}>
          {scale.ticks.map((tick) => (
            <div
              key={tick}
              className={
                tick === 0
                  ? "absolute inset-x-0 h-px bg-border"
                  : "absolute inset-x-0 h-px bg-border/50"
              }
              style={{ bottom: Y(tick) }}
            />
          ))}
          {steps.map((step, index) => {
            const low = Math.min(step.from, step.to);
            const high = Math.max(step.from, step.to);
            const next = steps[index + 1];
            const isTotal = step.kind === "total";
            // Rounded data end: the top for growth and totals, the
            // bottom for a drop.
            const radius = step.kind === "down" ? "0 0 4px 4px" : "4px 4px 0 0";
            return (
              // biome-ignore lint/a11y/noStaticElementInteractions: pointer hover; every value is also printed on the bar and in the table view
              <div
                key={step.key}
                className="absolute inset-y-0"
                style={{ left: `${index * slot}%`, width: `${slot}%` }}
                onMouseEnter={() => setHovered(index)}
                onMouseLeave={() => setHovered(null)}
              >
                <div
                  className="absolute left-1/2 -translate-x-1/2"
                  style={{
                    width: "min(24px, 60%)",
                    bottom: Y(low),
                    height: Math.max(1, Y(high) - Y(low)),
                    borderRadius: radius,
                    backgroundColor: WATERFALL_COLORS[step.kind],
                    opacity: hovered === null || hovered === index ? 1 : 0.6,
                  }}
                />
                <span
                  className="absolute left-1/2 -translate-x-1/2 whitespace-nowrap text-[11px] text-foreground tabular-nums"
                  style={{ bottom: Y(high) + 2 }}
                >
                  {isTotal ? format(step.value) : signedFormat(step.value)}
                </span>
                {next && (
                  <div
                    className="absolute h-px bg-muted-foreground/50"
                    style={{
                      bottom: Y(step.to),
                      left: "calc(50% + min(12px, 30%))",
                      width: "calc(100% - 2 * min(12px, 30%))",
                    }}
                  />
                )}
              </div>
            );
          })}
        </div>
        {hovered !== null && (
          <ChartTooltip
            title={steps[hovered].label}
            className="top-0 -translate-x-1/2"
            style={{
              left: `clamp(4rem, ${(hovered + 0.5) * slot}%, calc(100% - 4rem))`,
            }}
            rows={[
              {
                key: "value",
                label: steps[hovered].kind === "total" ? "Level" : "Change",
                value:
                  steps[hovered].kind === "total"
                    ? format(steps[hovered].value)
                    : signedFormat(steps[hovered].value),
              },
              ...(steps[hovered].kind === "total"
                ? []
                : [
                    {
                      key: "after",
                      label: "Level after",
                      value: format(steps[hovered].to),
                    },
                  ]),
            ]}
          />
        )}
      </div>
      <div
        className="flex text-[11px] text-muted-foreground"
        aria-hidden="true"
      >
        {steps.map((step) => (
          <span key={step.key} className="flex-1 truncate text-center">
            {step.label}
          </span>
        ))}
      </div>
    </div>
  );
}
