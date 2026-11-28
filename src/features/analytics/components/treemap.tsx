"use client";

import { useState } from "react";
import { ChartTooltip } from "./chart-panel";
import { Squarify } from "./material-chart-math";
import { useElementWidth } from "./use-element-width";

export interface TreemapItem {
  key: string;
  label: string;
  value: number;
  valueLabel: string;
  // Second line inside the tile and in the tooltip ("12 days left").
  detail: string;
  color: string;
  // Ink for text inside the tile — picked by the fill's luminance.
  ink: "light" | "dark" | "foreground";
}

const GAP_PX = 2;
const MIN_LABEL_WIDTH = 72;
const MIN_LABEL_HEIGHT = 40;

// Squarified treemap: area = value. Tiles are separated by a 2px surface
// gap; a label goes inside only when it fits, otherwise the tile's value
// lives in its tooltip (and the table view).
export function Treemap({
  items,
  height = 240,
}: {
  items: TreemapItem[];
  height?: number;
}) {
  const { ref, width } = useElementWidth<HTMLDivElement>();
  const [hovered, setHovered] = useState<string | null>(null);
  const tiles = Squarify(items, (item) => item.value, {
    x: 0,
    y: 0,
    width,
    height,
  });
  const hoveredTile = tiles.find((tile) => tile.item.key === hovered);

  return (
    <div ref={ref} className="relative w-full" style={{ height }}>
      {tiles.length === 0 && (
        <div className="absolute inset-0 flex items-center justify-center rounded-lg bg-muted/40 text-sm text-muted-foreground">
          No packets used in this period.
        </div>
      )}
      {tiles.map((tile) => {
        const fits =
          tile.width >= MIN_LABEL_WIDTH && tile.height >= MIN_LABEL_HEIGHT;
        return (
          // biome-ignore lint/a11y/noStaticElementInteractions: pointer hover; every tile's value is in the table view
          <div
            key={tile.item.key}
            className="absolute overflow-hidden rounded-[4px] p-2 text-xs"
            style={{
              left: tile.x + GAP_PX / 2,
              top: tile.y + GAP_PX / 2,
              width: Math.max(0, tile.width - GAP_PX),
              height: Math.max(0, tile.height - GAP_PX),
              backgroundColor: tile.item.color,
              color:
                tile.item.ink === "light"
                  ? "#ffffff"
                  : tile.item.ink === "dark"
                    ? "#0b0b0b"
                    : "var(--color-foreground)",
              opacity: hovered === null || hovered === tile.item.key ? 1 : 0.7,
            }}
            onMouseEnter={() => setHovered(tile.item.key)}
            onMouseLeave={() => setHovered(null)}
          >
            {fits && (
              <>
                <div className="truncate font-medium">{tile.item.label}</div>
                <div className="truncate tabular-nums">
                  {tile.item.valueLabel}
                </div>
                {tile.height >= MIN_LABEL_HEIGHT + 16 && (
                  <div className="truncate opacity-80">{tile.item.detail}</div>
                )}
              </>
            )}
          </div>
        );
      })}
      {hoveredTile && (
        <ChartTooltip
          title={hoveredTile.item.label}
          className="-translate-x-1/2"
          style={{
            left: Math.min(
              Math.max(hoveredTile.x + hoveredTile.width / 2, 64),
              width - 64,
            ),
            top: Math.max(0, hoveredTile.y + 4),
          }}
          rows={[
            { key: "used", label: "Used", value: hoveredTile.item.valueLabel },
            { key: "detail", label: "Runway", value: hoveredTile.item.detail },
          ]}
        />
      )}
    </div>
  );
}
