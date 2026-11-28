"use client";

import { PackageIcon, WarningIcon } from "@phosphor-icons/react";
import { Card, CardContent } from "@/components/ui/card";
import { type Tone, ToneBadge, ToneColor } from "@/components/ui/tone-badge";
import { FormatMaterialQuantity } from "@/features/raw-materials/material-units";
import { FormatKg } from "@/lib/format";
import { FormatPacking, type PackingUnit } from "@/lib/packing";
import type {
  ProductionReportDTO,
  WaxCheckDTO,
} from "../validators/analytics.schema";
import { PacketCartonBalance, RunwayStatusFor } from "./material-chart-math";
import {
  CartonRows,
  CombineRows,
  FormatDays,
  MEASURE_COLOR,
  N,
  PacketRows,
  SumOf,
  WaxRow,
} from "./material-view-data";
import { RUNWAY_TONE } from "./runway-bar";
import { StatTile } from "./stat-tile";

function SummaryTile({
  label,
  value,
  hint,
}: {
  label: string;
  value: string;
  hint?: string;
}) {
  return (
    <Card size="sm">
      <CardContent className="flex flex-col gap-0.5">
        <span className="text-xs text-muted-foreground">{label}</span>
        <span className="text-lg font-semibold tabular-nums">{value}</span>
        {hint && <span className="text-xs text-muted-foreground">{hint}</span>}
      </CardContent>
    </Card>
  );
}

const WAX_CHECK_TONE: Record<WaxCheckDTO["status"], Tone> = {
  UNDER: "critical",
  OVER: "warning",
  OK: "good",
  NOT_COUNTED: "info",
};

// The under-production verdict for the selected period. The gap is
// shown in the selected unit; the kg figures underneath are the wax.
export function WaxCheckBanner({
  check,
  unit,
}: {
  check: WaxCheckDTO;
  unit: PackingUnit;
}) {
  const gapCartons = Math.abs(Number(check.gapCartons));
  const gapKg = Math.abs(Number(check.gapKg));
  const copy: Record<WaxCheckDTO["status"], { title: string; detail: string }> =
    {
      UNDER: {
        title: `Under-production: about ${FormatPacking(gapCartons, unit)} short`,
        detail: `${FormatKg(check.actualKg)} of wax was used, but the cartons produced only account for ${FormatKg(check.expectedKg)}. ${FormatKg(gapKg)} of wax is unaccounted for — waste, spoiled candles, or production not recorded.`,
      },
      OVER: {
        title: `More produced than the wax used explains (${FormatPacking(gapCartons, unit)})`,
        detail: `The cartons produced need ${FormatKg(check.expectedKg)} of wax, but only ${FormatKg(check.actualKg)} is accounted for. A wax delivery may not have been recorded, or a wax count was off.`,
      },
      OK: {
        title: "No production deficit",
        detail: `Wax used (${FormatKg(check.actualKg)}) matches what the cartons produced need (${FormatKg(check.expectedKg)}).`,
      },
      NOT_COUNTED: {
        title: "Count the wax to check for under-production",
        detail: `Production used ${FormatKg(check.expectedKg)} of wax on paper. Only a physical wax count in this period shows whether more was really used.`,
      },
    };
  const nothingToCheck =
    check.status === "NOT_COUNTED" && Number(check.expectedKg) === 0;
  const text = nothingToCheck
    ? {
        title: "No production recorded",
        detail:
          "Nothing was accepted from production in this period, so there's no wax use to check.",
      }
    : copy[check.status];

  return (
    <div
      className="flex flex-col gap-1 rounded-xl border p-4"
      style={{
        borderColor: `color-mix(in oklab, ${ToneColor(WAX_CHECK_TONE[check.status])} 45%, transparent)`,
        backgroundColor: `color-mix(in oklab, ${ToneColor(WAX_CHECK_TONE[check.status])} 8%, transparent)`,
      }}
    >
      <span className="flex items-center gap-2 font-semibold">
        <ToneBadge tone={WAX_CHECK_TONE[check.status]}>
          {check.status === "UNDER"
            ? "Deficit"
            : check.status === "OVER"
              ? "Check"
              : check.status === "OK"
                ? "OK"
                : "Not counted"}
        </ToneBadge>
        {text.title}
      </span>
      <span className="text-sm text-muted-foreground">{text.detail}</span>
    </div>
  );
}

interface MeasureTile {
  key: "wax" | "crt" | "pkt";
  label: string;
  kind: "GENERAL" | "CARTON" | "PACKET";
  used: number;
  previous: number | null;
  trend: number[];
  combined: ReturnType<typeof CombineRows> | null;
}

// Meter: the share of this period's stock (opening + received) still
// on hand, colored by how long it lasts.
function MeterFor(tile: MeasureTile) {
  if (!tile.combined) return undefined;
  const available = tile.combined.opening + tile.combined.received;
  const status = RunwayStatusFor(tile.combined.daysLeft);
  return {
    fraction: available > 0 ? tile.combined.closing / available : 0,
    color: ToneColor(RUNWAY_TONE[status]),
    label: `${FormatMaterialQuantity(tile.combined.closing, tile.kind)} on hand · ${FormatDays(tile.combined.daysLeft)}${tile.combined.daysLeft === null ? "" : " left"}`,
  };
}

export function MaterialOverview({
  data,
  unit,
}: {
  data: ProductionReportDTO;
  unit: PackingUnit;
}) {
  const wax = WaxRow(data);
  const cartons = CartonRows(data);
  const packets = PacketRows(data);
  const previousLabel = data.previous?.periodLabel ?? "";
  const tiles: MeasureTile[] = [
    {
      key: "wax",
      label: "Wax used",
      kind: "GENERAL",
      used: N(wax?.consumedKg),
      previous: data.previous ? N(data.previous.waxUsedKg) : null,
      trend: data.trend.map((point) => N(point.waxUsedKg)),
      combined: wax ? CombineRows([wax]) : null,
    },
    {
      key: "crt",
      label: "Cartons used (crt)",
      kind: "CARTON",
      used: SumOf(cartons, (row) => N(row.consumedKg)),
      previous: data.previous ? N(data.previous.cartonsUsed) : null,
      trend: data.trend.map((point) => N(point.cartonsUsed)),
      combined: cartons.length ? CombineRows(cartons) : null,
    },
    {
      key: "pkt",
      label: "Packets used (pkt)",
      kind: "PACKET",
      used: SumOf(packets, (row) => N(row.consumedKg)),
      previous: data.previous ? N(data.previous.packetsUsed) : null,
      trend: data.trend.map((point) => N(point.packetsUsed)),
      combined: packets.length ? CombineRows(packets) : null,
    },
  ];

  const crtOnHand = SumOf(cartons, (row) => N(row.closingKg));
  const pktOnHand = SumOf(packets, (row) => N(row.closingKg));
  const balance = PacketCartonBalance(pktOnHand, crtOnHand);

  const totalProduced = SumOf(data.products, (row) => N(row.producedCartons));
  const totalSold = SumOf(data.products, (row) => N(row.soldCartons));
  const totalWax = SumOf(data.products, (row) => N(row.waxKg));

  return (
    <div className="flex flex-col gap-4">
      {data.waxCheck && <WaxCheckBanner check={data.waxCheck} unit={unit} />}

      <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
        {tiles.map((tile) => (
          <StatTile
            key={tile.key}
            label={tile.label}
            value={tile.used}
            format={(value) => FormatMaterialQuantity(value, tile.kind)}
            delta={
              tile.previous === null
                ? undefined
                : {
                    previous: tile.previous,
                    label: previousLabel,
                    upIsGood: null,
                  }
            }
            trend={{ values: tile.trend, color: MEASURE_COLOR[tile.key] }}
            meter={MeterFor(tile)}
          />
        ))}
      </div>

      {cartons.length > 0 && packets.length > 0 && (
        <p className="flex flex-wrap items-center gap-2 text-sm text-muted-foreground">
          {balance.status === "short" ? (
            <ToneBadge tone="warning" icon={WarningIcon}>
              Short
            </ToneBadge>
          ) : (
            <ToneBadge tone="neutral" icon={PackageIcon}>
              Balance
            </ToneBadge>
          )}
          <span>
            pkt on hand covers{" "}
            <span className="font-medium text-foreground tabular-nums">
              {FormatMaterialQuantity(balance.covers, "CARTON")}
            </span>{" "}
            (30 pkt each), against{" "}
            <span className="font-medium text-foreground tabular-nums">
              {FormatMaterialQuantity(crtOnHand, "CARTON")}
            </span>{" "}
            on hand
            {balance.status === "short"
              ? " — not enough packets to fill every carton."
              : "."}
          </span>
        </p>
      )}

      <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
        <SummaryTile
          label="Produced"
          value={FormatPacking(totalProduced, unit)}
        />
        <SummaryTile label="Sold" value={FormatPacking(totalSold, unit)} />
        <SummaryTile
          label="Wax used for production"
          value={FormatKg(totalWax)}
          hint="7 kg per Normal carton, 8.5 kg per Plus"
        />
      </div>
    </div>
  );
}
