"use client";

import {
  ArrowDownRightIcon,
  ArrowUpRightIcon,
  type Icon,
} from "@phosphor-icons/react";
import Link from "next/link";
import type * as React from "react";
import { MOTION } from "@/components/motion/motion-tokens";
import { Card, CardContent } from "@/components/ui/card";
import { EMPTY_VALUE, FormatNumber, FormatPercent } from "@/lib/format";
import { cn } from "@/lib/utils";
import { Sparkline } from "./sparkline";

// Change vs. a comparison value, as "+12.5% vs yesterday". Up isn't
// always good (e.g. debt), so the caller says which direction is good —
// or null when neither is (material use), which keeps the arrow neutral.
function DeltaLine({
  current,
  previous,
  label,
  upIsGood,
}: {
  current: number;
  previous: number;
  label: string;
  upIsGood: boolean | null;
}) {
  if (previous === 0) {
    return (
      <span className="text-xs text-muted-foreground">
        {current === 0 ? `Same as ${label}` : `None ${label}`}
      </span>
    );
  }
  const percent = ((current - previous) / Math.abs(previous)) * 100;
  const isUp = percent > 0;
  const isGood = percent === 0 || upIsGood === null ? null : isUp === upIsGood;
  const Arrow = isUp ? ArrowUpRightIcon : ArrowDownRightIcon;
  return (
    <span className="flex items-center gap-1 text-xs text-muted-foreground">
      {percent !== 0 && (
        <Arrow
          weight="bold"
          className="size-3"
          style={{
            color:
              isGood === null
                ? "var(--color-muted-foreground)"
                : isGood
                  ? "var(--color-status-good)"
                  : "var(--color-status-critical)",
          }}
        />
      )}
      <span className="font-medium text-foreground tabular-nums">
        {FormatPercent(percent, { signed: true })}
      </span>
      vs {label}
    </span>
  );
}

// Epic 16/17 stat tile, extended in Epic 21: a null value renders as "—"
// (not computable — e.g. profit with no cost data) instead of 0, and a
// tile can carry an icon, a hint line, a delta vs. a comparison value,
// and a link to the page that explains the number. The material views
// (2026-11-28) added a sparkline and a meter (a fill bar whose track is a
// lighter step of the fill's own color).
export function StatTile({
  label,
  value,
  format = (n: number) => FormatNumber(n, 0),
  icon: IconComponent,
  hint,
  delta,
  trend,
  meter,
  href,
  className,
}: {
  label: string;
  value: number | null;
  format?: (value: number) => string;
  icon?: Icon;
  hint?: React.ReactNode;
  delta?: { previous: number; label: string; upIsGood?: boolean | null };
  trend?: { values: number[]; color?: string };
  meter?: { fraction: number; label: string; color: string };
  href?: string;
  className?: string;
}) {
  const content = (
    <Card
      className={cn(
        "h-full",
        href && "transition-colors hover:bg-muted/40",
        className,
      )}
    >
      <CardContent className="flex h-full flex-col gap-1.5">
        <span className="flex items-center gap-1.5 text-sm text-muted-foreground">
          {IconComponent && <IconComponent className="size-4" />}
          {label}
        </span>
        <span className="flex items-end justify-between gap-2">
          <span className="text-2xl font-semibold tracking-tight tabular-nums">
            {value === null ? EMPTY_VALUE : format(value)}
          </span>
          {trend && (
            <Sparkline
              values={trend.values}
              color={trend.color}
              className="mb-1 shrink-0"
            />
          )}
        </span>
        {delta && value !== null && (
          <DeltaLine
            current={value}
            previous={delta.previous}
            label={delta.label}
            upIsGood={delta.upIsGood === undefined ? true : delta.upIsGood}
          />
        )}
        {meter && (
          <span className="mt-1 flex flex-col gap-1">
            <span
              className="h-1.5 overflow-hidden rounded-full"
              style={{
                backgroundColor: `color-mix(in oklab, ${meter.color} 18%, transparent)`,
              }}
            >
              <span
                className="block h-full rounded-full"
                style={{
                  width: `${Math.max(0, Math.min(1, meter.fraction)) * 100}%`,
                  backgroundColor: meter.color,
                  transition: `width ${MOTION.updateMs}ms ${MOTION.easeOut}`,
                }}
              />
            </span>
            <span className="text-xs text-muted-foreground">{meter.label}</span>
          </span>
        )}
        {hint && <span className="text-xs text-muted-foreground">{hint}</span>}
      </CardContent>
    </Card>
  );

  return href ? (
    <Link
      href={href}
      className="block rounded-xl outline-none focus-visible:ring-2 focus-visible:ring-ring"
    >
      {content}
    </Link>
  ) : (
    content
  );
}
