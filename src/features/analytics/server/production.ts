import {
  CompareProductNames,
  SortByProductOrder,
} from "@/features/products/product-order";
import {
  PackagingProductName,
  SortMaterials,
} from "@/features/raw-materials/material-order";
import type {
  Prisma,
  RawMaterialEntryType,
  RawMaterialKind,
} from "@/generated/prisma/client";
import {
  type CartonSize,
  KG_PER_CARTON,
  PACKETS_PER_CARTON,
  WAX_MATERIAL_NAME,
} from "@/lib/packing";
import { prisma } from "@/lib/prisma";
import { EffectiveDate } from "@/lib/received-date";
import { InPeriod, Sum, ZERO } from "./decimal";
import {
  BuildDayBuckets,
  BuildPeriodWindow,
  BuildRangeBuckets,
  BuildRangePeriod,
  type PeriodBounds,
  PreviousRangePeriod,
  type ReportGranularity,
} from "./periods";

// Ledger quantities, normalized to a signed delta (+ in, − out).
// StockLedgerEntry.quantityKg is already signed (SALE is stored negative);
// RawMaterialLedgerEntry stores a positive magnitude for RECEIVED/CONSUMED
// with direction implied by type, and a signed delta for ADJUSTMENT.
export interface MaterialMovement {
  materialId: string;
  type: RawMaterialEntryType;
  quantityKg: Prisma.Decimal;
  createdAt: Date;
}

export interface StockMovement {
  productId: string;
  type: "ACCEPT" | "SALE" | "ADJUSTMENT" | "SALE_VOID" | "SALE_RESTORE";
  quantityKg: Prisma.Decimal; // signed
  createdAt: Date;
}

export function MaterialDelta(entry: MaterialMovement): Prisma.Decimal {
  if (entry.type === "RECEIVED") return entry.quantityKg;
  if (entry.type === "CONSUMED") return entry.quantityKg.negated();
  if (entry.type === "SALE_USE" || entry.type === "SALE_RESTORE") {
    return entry.quantityKg.negated();
  }
  return entry.quantityKg;
}

// What a material was used for in some window: production use
// (CONSUMED), plus packaging used by sales net of voids (SALE_VOID gives
// it back, SALE_RESTORE takes it again). Positive = used.
export function UsedQuantity(entries: MaterialMovement[]): Prisma.Decimal {
  return entries.reduce((sum, entry) => {
    if (
      entry.type === "CONSUMED" ||
      entry.type === "SALE_USE" ||
      entry.type === "SALE_RESTORE"
    ) {
      return sum.plus(entry.quantityKg);
    }
    if (entry.type === "SALE_VOID") return sum.minus(entry.quantityKg);
    return sum;
  }, ZERO);
}

const DAY_MS = 86_400_000;

// Days of the window that have happened: a still-running period only
// counts up to `now`, so today's use isn't averaged over days that
// haven't come yet. Never less than one day.
export function ElapsedDays(start: Date, end: Date, now: Date): number {
  const stop = Math.min(
    end.getTime(),
    Math.max(now.getTime(), start.getTime()),
  );
  return Math.max(1, (stop - start.getTime()) / DAY_MS);
}

// Stock runway: how many days what's on hand lasts at the average daily
// use. Null when nothing was used (it doesn't run out at this rate); 0
// when nothing is left.
export function DaysLeft(
  onHand: Prisma.Decimal,
  avgDailyUse: Prisma.Decimal,
): Prisma.Decimal | null {
  if (avgDailyUse.lessThanOrEqualTo(0)) return null;
  if (onHand.lessThanOrEqualTo(0)) return ZERO;
  return onHand.dividedBy(avgDailyUse);
}

// Packaging the finished-goods stock on hand will use when it sells
// (PackagingForSale: 1 crt per whole carton, 30 pkt per carton). A carton
// or packet needs the stock of the products packed in it (each product
// has its own carton since 2026-11-30, but one can be shared). Negative
// stock needs nothing. Null for general materials.
export function PackagingNeededForStock(
  kind: RawMaterialKind,
  materialId: string,
  products: {
    cartonMaterialId: string | null;
    packetMaterialId: string | null;
    closingCartons: Prisma.Decimal;
  }[],
): Prisma.Decimal | null {
  if (kind === "GENERAL") return null;
  const stocked = products.filter(
    (product) =>
      product.closingCartons.greaterThan(0) &&
      (kind === "CARTON"
        ? product.cartonMaterialId === materialId
        : product.packetMaterialId === materialId),
  );
  return kind === "CARTON"
    ? Sum(stocked, (product) => product.closingCartons.floor())
    : Sum(stocked, (product) => product.closingCartons).times(
        PACKETS_PER_CARTON,
      );
}

// Opening/closing for a past period, reconstructed from the live balance:
// closing = live balance − every movement after the period ended;
// opening = closing − every movement inside the period. Using the full
// signed delta (adjustments and voids included) is what keeps
// Opening + Received − Consumed ± Adjusted = Closing true on every row —
// before Epic 21 adjustments were ignored and the opening figure drifted.
function OpeningClosing<T>(
  liveBalance: Prisma.Decimal,
  entries: T[],
  period: PeriodBounds,
  delta: (entry: T) => Prisma.Decimal,
  createdAt: (entry: T) => Date,
) {
  const after = Sum(
    entries.filter((entry) => createdAt(entry) >= period.end),
    delta,
  );
  const within = Sum(
    entries.filter((entry) => InPeriod(createdAt(entry), period)),
    delta,
  );
  const closing = liveBalance.minus(after);
  return { opening: closing.minus(within), closing };
}

// |actual − expected| wax within this is normal noise (scale rounding,
// a few spoiled candles), not a deficit: 0.5% of the expected wax, and
// never less than 1 kg.
const WAX_TOLERANCE_RATIO = 0.005;
const WAX_TOLERANCE_MIN_KG = 1;

export type WaxCheckStatus = "UNDER" | "OVER" | "OK" | "NOT_COUNTED";

// Under-production check (2026-11-25). Each carton takes a fixed amount
// of wax (7 kg Normal, 8.5 kg Plus — src/lib/packing.ts), so the cartons
// produced say how much wax *should* have gone; accepting stock takes
// exactly that off the wax balance. What wax *actually* went is only
// known from a physical wax count: a count that finds less wax than
// recorded means more was used than the output accounts for — under-
// production (or waste/loss). Before automatic consumption, CONSUMED
// entries were typed in, so older periods compare those against output
// the same way.
export function ComputeWaxCheck(input: {
  expectedKg: Prisma.Decimal; // wax the accepted cartons account for
  producedCartons: Prisma.Decimal;
  consumedKg: Prisma.Decimal; // CONSUMED entries in the period
  countCorrectionKg: Prisma.Decimal; // signed ADJUSTMENT sum
  hasCount: boolean;
}) {
  // A count that finds less wax (negative correction) means that much
  // more was used.
  const actualKg = input.consumedKg.minus(input.countCorrectionKg);
  const gapKg = actualKg.minus(input.expectedKg);
  const kgPerCarton = input.producedCartons.greaterThan(0)
    ? input.expectedKg.dividedBy(input.producedCartons)
    : KG_PER_CARTON.NORMAL;
  const gapCartons = gapKg.dividedBy(kgPerCarton);
  const tolerance = Math.max(
    WAX_TOLERANCE_MIN_KG,
    input.expectedKg.toNumber() * WAX_TOLERANCE_RATIO,
  );
  const withinTolerance = gapKg.abs().toNumber() <= tolerance;

  let status: WaxCheckStatus;
  if (withinTolerance) status = input.hasCount ? "OK" : "NOT_COUNTED";
  else status = gapKg.greaterThan(0) ? "UNDER" : "OVER";

  return {
    status,
    expectedKg: input.expectedKg.toString(),
    actualKg: actualKg.toString(),
    countCorrectionKg: input.countCorrectionKg.toString(),
    gapKg: gapKg.toString(),
    gapCartons: gapCartons.toDecimalPlaces(6).toString(),
    hasCount: input.hasCount,
  };
}

// Decimal → string with at most 6 dp (cartons and averages repeat).
const Fixed = (value: Prisma.Decimal) => value.toDecimalPlaces(6).toString();

export function ComputeProductionReport(input: {
  granularity: ReportGranularity | "CUSTOM";
  // Trend buckets, oldest first.
  periods: PeriodBounds[];
  // The period the tables describe; defaults to the last trend bucket.
  // A custom range passes the whole range here (Epic 22).
  period?: PeriodBounds;
  // What "vs. last period" compares against; defaults to the trend's
  // second-to-last bucket. Null/absent with a custom range = no delta.
  previousPeriod?: PeriodBounds | null;
  // Caps the runway window at today for a still-running period.
  // Defaults to the window's end (every day of it counted).
  now?: Date;
  materials: {
    id: string;
    name: string;
    kind: RawMaterialKind;
    balanceKg: Prisma.Decimal;
  }[];
  products: {
    id: string;
    name: string;
    sku: string;
    cartonSize: CartonSize;
    balanceKg: Prisma.Decimal;
    packetMaterialId?: string | null;
    cartonMaterialId?: string | null;
  }[];
  materialEntries: MaterialMovement[];
  stockEntries: StockMovement[];
  offset: number;
}) {
  const { periods, materialEntries, stockEntries } = input;
  const period = input.period ?? periods[periods.length - 1];
  const previousPeriod =
    input.previousPeriod !== undefined
      ? input.previousPeriod
      : input.period
        ? null
        : (periods[periods.length - 2] ?? null);
  // The trend window — the runway averages over it, the heatmap covers it.
  const window = { start: periods[0].start, end: period.end };
  const windowDays = ElapsedDays(
    window.start,
    window.end,
    input.now ?? window.end,
  );
  const sizeOf = new Map(
    input.products.map((product) => [product.id, product.cartonSize]),
  );
  // Stock is stored in kg; every finished-goods figure is reported in
  // cartons of that product.
  const ToCartons = (productId: string, kg: Prisma.Decimal) =>
    kg.dividedBy(KG_PER_CARTON[sizeOf.get(productId) ?? "NORMAL"]);
  const wax = input.materials.find(
    (material) =>
      material.name.toLowerCase() === WAX_MATERIAL_NAME.toLowerCase(),
  );
  const kindOf = new Map(
    input.materials.map((material) => [material.id, material.kind]),
  );
  const nameOf = new Map(
    input.materials.map((material) => [material.id, material.name]),
  );
  const entriesOf = (materialId: string) =>
    materialEntries.filter((entry) => entry.materialId === materialId);
  const inBounds = (entries: MaterialMovement[], bounds: PeriodBounds) =>
    entries.filter((entry) => InPeriod(entry.createdAt, bounds));

  const productRows = input.products.map((product) => {
    const entries = stockEntries.filter(
      (entry) => entry.productId === product.id,
    );
    const inPeriod = entries.filter((entry) =>
      InPeriod(entry.createdAt, period),
    );
    const received = Sum(
      inPeriod.filter((entry) => entry.type === "ACCEPT"),
      (entry) => entry.quantityKg,
    );
    // Net sold: SALE entries are negative, SALE_VOID entries give the
    // voided quantity back, so a voided sale nets to zero consumption;
    // SALE_RESTORE (Epic 24) takes it again.
    const consumed = Sum(
      inPeriod.filter(
        (entry) =>
          entry.type === "SALE" ||
          entry.type === "SALE_VOID" ||
          entry.type === "SALE_RESTORE",
      ),
      (entry) => entry.quantityKg,
    ).negated();
    const adjusted = Sum(
      inPeriod.filter((entry) => entry.type === "ADJUSTMENT"),
      (entry) => entry.quantityKg,
    );
    const { opening, closing } = OpeningClosing(
      product.balanceKg,
      entries,
      period,
      (entry) => entry.quantityKg,
      (entry) => entry.createdAt,
    );
    const Cartons = (kg: Prisma.Decimal) => Fixed(ToCartons(product.id, kg));

    return {
      closing: ToCartons(product.id, closing),
      row: {
        productId: product.id,
        productName: product.name,
        productSku: product.sku,
        cartonSize: product.cartonSize,
        packetMaterialId: product.packetMaterialId ?? null,
        cartonMaterialId: product.cartonMaterialId ?? null,
        openingCartons: Cartons(opening),
        producedCartons: Cartons(received),
        soldCartons: Cartons(consumed),
        adjustedCartons: Cartons(adjusted),
        closingCartons: Cartons(closing),
        // Produced kg is the wax those cartons took.
        waxKg: received.toString(),
      },
    };
  });
  const products = productRows.map((product) => product.row);
  const stockForPackaging = productRows.map((product) => ({
    packetMaterialId: product.row.packetMaterialId,
    cartonMaterialId: product.row.cartonMaterialId,
    closingCartons: product.closing,
  }));

  const materialRows = input.materials.map((material) => {
    const entries = entriesOf(material.id);
    const inPeriod = inBounds(entries, period);
    const received = Sum(
      inPeriod.filter((entry) => entry.type === "RECEIVED"),
      (entry) => entry.quantityKg,
    );
    const consumed = UsedQuantity(inPeriod);
    const adjusted = Sum(
      inPeriod.filter((entry) => entry.type === "ADJUSTMENT"),
      (entry) => entry.quantityKg,
    );
    const { opening, closing } = OpeningClosing(
      material.balanceKg,
      entries,
      period,
      MaterialDelta,
      (entry) => entry.createdAt,
    );
    // Runway: closing ÷ average daily use over the trend window.
    const avgDailyUse = UsedQuantity(
      entries.filter(
        (entry) =>
          entry.createdAt >= window.start && entry.createdAt < window.end,
      ),
    ).dividedBy(windowDays);
    const daysLeft = DaysLeft(closing, avgDailyUse);
    const needed = PackagingNeededForStock(
      material.kind,
      material.id,
      stockForPackaging,
    );

    return {
      materialId: material.id,
      materialName: material.name,
      kind: material.kind,
      openingKg: opening.toString(),
      receivedKg: received.toString(),
      consumedKg: consumed.toString(),
      adjustedKg: adjusted.toString(),
      closingKg: closing.toString(),
      avgDailyUse: Fixed(avgDailyUse),
      daysLeft: daysLeft === null ? null : Fixed(daysLeft),
      neededForStock: needed === null ? null : Fixed(needed),
    };
  });
  // Same Opening/Received/Consumption/Closing table, split: kg materials
  // (wax, kir) and packaging (crt, pkt — used by sales).
  const materials = materialRows.filter((row) => row.kind === "GENERAL");
  const packaging = materialRows.filter((row) => row.kind !== "GENERAL");

  // Net packaging used by sales in a bucket: crt, pkt, and pkt split by
  // packet (only packets that moved).
  function PackagingUsedIn(bounds: PeriodBounds) {
    const inside = materialEntries.filter(
      (entry) =>
        kindOf.get(entry.materialId) !== "GENERAL" &&
        kindOf.has(entry.materialId) &&
        InPeriod(entry.createdAt, bounds),
    );
    const byMaterial = new Map<string, MaterialMovement[]>();
    for (const entry of inside) {
      byMaterial.set(entry.materialId, [
        ...(byMaterial.get(entry.materialId) ?? []),
        entry,
      ]);
    }
    let cartons = ZERO;
    let packets = ZERO;
    const packetsByMaterial: {
      materialId: string;
      name: string;
      quantity: string;
    }[] = [];
    for (const [materialId, entries] of byMaterial) {
      const used = UsedQuantity(entries);
      if (kindOf.get(materialId) === "CARTON") {
        cartons = cartons.plus(used);
      } else {
        packets = packets.plus(used);
        if (!used.isZero()) {
          packetsByMaterial.push({
            materialId,
            name: nameOf.get(materialId) ?? "",
            quantity: used.toString(),
          });
        }
      }
    }
    packetsByMaterial.sort((a, b) =>
      CompareProductNames(
        PackagingProductName(a.name),
        PackagingProductName(b.name),
      ),
    );
    return { cartons, packets, packetsByMaterial };
  }

  const WaxUsedIn = (bounds: PeriodBounds) =>
    wax ? UsedQuantity(inBounds(entriesOf(wax.id), bounds)) : ZERO;

  function WaxCheckFor(bounds: PeriodBounds) {
    const accepted = stockEntries.filter(
      (entry) => entry.type === "ACCEPT" && InPeriod(entry.createdAt, bounds),
    );
    const waxEntries = wax ? inBounds(entriesOf(wax.id), bounds) : [];
    const counts = waxEntries.filter((entry) => entry.type === "ADJUSTMENT");
    return ComputeWaxCheck({
      expectedKg: Sum(accepted, (entry) => entry.quantityKg),
      producedCartons: Sum(accepted, (entry) =>
        ToCartons(entry.productId, entry.quantityKg),
      ),
      consumedKg: Sum(
        waxEntries.filter((entry) => entry.type === "CONSUMED"),
        (entry) => entry.quantityKg,
      ),
      countCorrectionKg: Sum(counts, (entry) => entry.quantityKg),
      hasCount: counts.length > 0,
    });
  }

  const trend = periods.map((bounds) => {
    const check = WaxCheckFor(bounds);
    const packagingUsed = PackagingUsedIn(bounds);
    return {
      periodKey: bounds.key,
      periodLabel: bounds.label,
      producedCartons: Fixed(
        Sum(
          stockEntries.filter(
            (entry) =>
              entry.type === "ACCEPT" && InPeriod(entry.createdAt, bounds),
          ),
          (entry) => ToCartons(entry.productId, entry.quantityKg),
        ),
      ),
      waxExpectedKg: check.expectedKg,
      waxActualKg: check.actualKg,
      waxUsedKg: WaxUsedIn(bounds).toString(),
      cartonsUsed: packagingUsed.cartons.toString(),
      packetsUsed: packagingUsed.packets.toString(),
      packetsByMaterial: packagingUsed.packetsByMaterial,
    };
  });

  const previousUsed = previousPeriod ? PackagingUsedIn(previousPeriod) : null;
  const previous =
    previousPeriod && previousUsed
      ? {
          periodLabel: previousPeriod.label,
          waxUsedKg: WaxUsedIn(previousPeriod).toString(),
          cartonsUsed: previousUsed.cartons.toString(),
          packetsUsed: previousUsed.packets.toString(),
        }
      : null;

  // Always one point per day (the heatmap), whatever the granularity.
  const daily = BuildDayBuckets(window.start, window.end).map((bounds) => {
    const used = PackagingUsedIn(bounds);
    return {
      dateKey: bounds.key,
      label: bounds.label,
      cartonsUsed: used.cartons.toString(),
      packetsUsed: used.packets.toString(),
    };
  });

  return {
    granularity: input.granularity,
    periodLabel: period.label,
    periodStart: period.start.toISOString(),
    periodEnd: period.end.toISOString(),
    offset: input.offset,
    hasNext: input.granularity !== "CUSTOM" && input.offset < 0,
    // Null when there's no Wax material to check against.
    waxCheck: wax ? WaxCheckFor(period) : null,
    // Days the runway averages over (fractional for a running period).
    windowDays: Number(windowDays.toFixed(4)),
    materials,
    packaging,
    products,
    trend,
    previous,
    daily,
  };
}

export async function BuildProductionReport(
  granularity: ReportGranularity,
  offset = 0,
  range: { from: string; to: string } | null = null,
  now = new Date(),
) {
  const periods = range
    ? BuildRangeBuckets(range.from, range.to)
    : BuildPeriodWindow(granularity, now, offset);
  const period = range ? BuildRangePeriod(range.from, range.to) : undefined;
  const previousPeriod = range
    ? PreviousRangePeriod(range.from, range.to)
    : (periods[periods.length - 2] ?? null);
  // Everything from the first trend period (or the previous period, for a
  // custom range) up to now: the trend needs the window, and
  // reconstructing a past period's closing needs every movement after it.
  const since =
    previousPeriod && previousPeriod.start < periods[0].start
      ? previousPeriod.start
      : periods[0].start;

  const [materials, products, materialEntries, stockEntries] =
    await Promise.all([
      // General materials (kg) and packaging (crt, pkt), in the material
      // order (material-order.ts).
      prisma.rawMaterial
        .findMany({ where: { isActive: true }, include: { balance: true } })
        .then(SortMaterials),
      prisma.product.findMany({
        where: { isActive: true },
        include: { stockBalance: true },
      }),
      // A received date is never after createdAt, so this still loads
      // every entry dated from `since` on; each is then filed under its
      // received day (EffectiveDate) — stock entered after a day off
      // counts on the day it came in.
      prisma.rawMaterialLedgerEntry
        .findMany({ where: { createdAt: { gte: since } } })
        .then(DatedByReceipt),
      prisma.stockLedgerEntry
        .findMany({ where: { createdAt: { gte: since } } })
        .then(DatedByReceipt),
    ]);

  return ComputeProductionReport({
    granularity: range ? "CUSTOM" : granularity,
    periods,
    period,
    previousPeriod,
    now,
    offset: range ? 0 : Math.min(0, offset),
    materials: materials.map((material) => ({
      id: material.id,
      name: material.name,
      kind: material.kind,
      balanceKg: material.balance?.quantityKg ?? ZERO,
    })),
    products: SortByProductOrder(products, (product) => product.name).map(
      (product) => ({
        id: product.id,
        name: product.name,
        sku: product.sku,
        cartonSize: product.cartonSize,
        balanceKg: product.stockBalance?.quantityKg ?? ZERO,
        packetMaterialId: product.packetMaterialId,
        cartonMaterialId: product.cartonMaterialId,
      }),
    ),
    materialEntries,
    stockEntries,
  });
}

function DatedByReceipt<T extends { receivedAt: Date | null; createdAt: Date }>(
  entries: T[],
): T[] {
  return entries.map((entry) => ({
    ...entry,
    createdAt: EffectiveDate(entry),
  }));
}
