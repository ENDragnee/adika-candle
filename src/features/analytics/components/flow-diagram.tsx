"use client";

import { useState } from "react";
import { cn } from "@/lib/utils";
import { ChartTooltip } from "./chart-panel";
import { FlowBandPath, FlowLayout, type FlowLink } from "./material-chart-math";

export interface FlowNodeMeta {
  key: string;
  label: string;
  // The node's amount in its own unit ("340 kg", "48 crt").
  valueLabel: string;
  color: string;
}

export interface FlowDiagramLink extends FlowLink {
  // The band's amount in the source's own unit.
  valueLabel: string;
}

const WIDTH = 600;
const HEIGHT = 200;
const NODE_WIDTH = 10;
const NODE_GAP = 14;
const LABEL_SPACE = 140;

// Two-column flow (Sankey-style): inputs on the left, what they became
// on the right, band widths on one common scale. On a phone the ribbons
// become a vertical list with a proportional bar per flow — ribbons
// squeezed to 340px are unreadable.
export function FlowDiagram({
  nodes,
  links,
}: {
  nodes: FlowNodeMeta[];
  links: FlowDiagramLink[];
}) {
  const [hovered, setHovered] = useState<number | null>(null);
  const meta = new Map(nodes.map((node) => [node.key, node]));
  const layout = FlowLayout(links, HEIGHT, NODE_GAP);
  const live = links.filter((link) => link.value > 0);
  const maxValue = Math.max(0, ...live.map((link) => link.value));
  const x0 = LABEL_SPACE;
  const x1 = WIDTH - LABEL_SPACE;

  if (live.length === 0) {
    return (
      <p className="py-8 text-center text-sm text-muted-foreground">
        Nothing used in this period.
      </p>
    );
  }

  return (
    <>
      <div className="relative mx-auto hidden w-full max-w-2xl sm:block">
        <svg
          viewBox={`0 0 ${WIDTH} ${HEIGHT}`}
          className="h-auto w-full overflow-visible"
          aria-hidden="true"
        >
          {layout.bands.map((band, index) => (
            // biome-ignore lint/a11y/noStaticElementInteractions: pointer hover; the list view below sm and the table view carry the same values
            <path
              key={`${band.source}-${band.target}`}
              d={FlowBandPath(band, x0 + NODE_WIDTH, x1)}
              fill={meta.get(band.source)?.color}
              fillOpacity={hovered === null || hovered === index ? 0.35 : 0.12}
              onMouseEnter={() => setHovered(index)}
              onMouseLeave={() => setHovered(null)}
            />
          ))}
          {layout.nodes.map((node) => (
            <rect
              key={`${node.column}-${node.key}`}
              x={node.column === 0 ? x0 : x1}
              y={node.y}
              width={NODE_WIDTH}
              height={Math.max(2, node.height)}
              rx={2}
              fill={meta.get(node.key)?.color}
            />
          ))}
          {layout.nodes.map((node) => {
            const info = meta.get(node.key);
            const isLeft = node.column === 0;
            return (
              <text
                key={`label-${node.column}-${node.key}`}
                x={isLeft ? x0 - 8 : x1 + NODE_WIDTH + 8}
                y={node.y + node.height / 2}
                textAnchor={isLeft ? "end" : "start"}
                dominantBaseline="middle"
                className="fill-foreground text-[12px]"
              >
                <tspan className="font-medium">{info?.label}</tspan>
                <tspan
                  x={isLeft ? x0 - 8 : x1 + NODE_WIDTH + 8}
                  dy="1.2em"
                  className="fill-muted-foreground text-[11px]"
                >
                  {info?.valueLabel}
                </tspan>
              </text>
            );
          })}
        </svg>
        {hovered !== null && layout.bands[hovered] && (
          <ChartTooltip
            title={`${meta.get(layout.bands[hovered].source)?.label} → ${meta.get(layout.bands[hovered].target)?.label}`}
            className="left-1/2 top-0 -translate-x-1/2"
            rows={[
              {
                key: "value",
                label: "Flow",
                value: live[hovered]?.valueLabel ?? "",
                color: meta.get(layout.bands[hovered].source)?.color,
              },
            ]}
          />
        )}
      </div>
      <ul className="flex flex-col gap-3 sm:hidden">
        {live.map((link) => {
          const source = meta.get(link.source);
          const target = meta.get(link.target);
          return (
            <li
              key={`${link.source}-${link.target}`}
              className="flex flex-col gap-1"
            >
              <span className="flex flex-wrap items-baseline gap-x-1.5 text-sm">
                <span className="font-medium">{source?.label}</span>
                <span className="text-muted-foreground">{link.valueLabel}</span>
                <span className="text-muted-foreground" aria-hidden="true">
                  →
                </span>
                <span className="sr-only">became</span>
                <span className="font-medium">{target?.label}</span>
                <span className="text-muted-foreground">
                  {target?.valueLabel}
                </span>
              </span>
              <span className="h-2 overflow-hidden rounded-full bg-muted">
                <span
                  className={cn("block h-full rounded-full")}
                  style={{
                    width: `${maxValue > 0 ? (link.value / maxValue) * 100 : 0}%`,
                    backgroundColor: source?.color,
                  }}
                />
              </span>
            </li>
          );
        })}
      </ul>
    </>
  );
}
