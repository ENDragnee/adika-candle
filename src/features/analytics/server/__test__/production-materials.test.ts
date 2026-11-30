import { describe, expect, it, vi } from "vitest";
import { Prisma } from "@/generated/prisma/client";

vi.mock("@/lib/prisma", () => ({ prisma: {} }));

import {
  BuildDayBuckets,
  BuildPeriodWindow,
  BuildRangePeriod,
  PreviousRangePeriod,
} from "../periods";
import {
  ComputeProductionReport,
  DaysLeft,
  ElapsedDays,
  type MaterialMovement,
  PackagingNeededForStock,
  type StockMovement,
  UsedQuantity,
} from "../production";

const D = (value: number) => new Prisma.Decimal(value);
// 2026-11-11 12:00 in Addis Ababa (UTC+3); local day starts 21:00Z.
const NOW = new Date("2026-11-11T09:00:00Z");
const TODAY = new Date("2026-11-11T06:00:00Z");
const YESTERDAY = new Date("2026-11-10T06:00:00Z");

function Entry(
  materialId: string,
  type: MaterialMovement["type"],
  quantity: number,
  createdAt = TODAY,
): MaterialMovement {
  return { materialId, type, quantityKg: D(quantity), createdAt };
}

function Report(input: {
  materialEntries?: MaterialMovement[];
  stockEntries?: StockMovement[];
  balances?: Partial<Record<"wax" | "crt" | "pktA" | "pktB", number>>;
  productBalanceKg?: number;
  now?: Date;
}) {
  const balances = input.balances ?? {};
  return ComputeProductionReport({
    granularity: "DAY",
    periods: BuildPeriodWindow("DAY", NOW, 0),
    offset: 0,
    now: input.now ?? NOW,
    materials: [
      {
        id: "wax",
        name: "Wax",
        kind: "GENERAL",
        balanceKg: D(balances.wax ?? 0),
      },
      {
        id: "crt",
        name: "crt",
        kind: "CARTON",
        balanceKg: D(balances.crt ?? 0),
      },
      {
        id: "pktA",
        name: "Marel pkt",
        kind: "PACKET",
        balanceKg: D(balances.pktA ?? 0),
      },
      {
        id: "pktB",
        name: "Color pkt",
        kind: "PACKET",
        balanceKg: D(balances.pktB ?? 0),
      },
    ],
    products: [
      {
        id: "p1",
        name: "Marel",
        sku: "M",
        cartonSize: "NORMAL",
        balanceKg: D(input.productBalanceKg ?? 0),
        cartonMaterialId: "crt",
        packetMaterialId: "pktA",
      },
    ],
    materialEntries: input.materialEntries ?? [],
    stockEntries: input.stockEntries ?? [],
  });
}

describe("UsedQuantity", () => {
  it("counts production use and sale use net of voids and restores", () => {
    const used = UsedQuantity([
      Entry("m", "CONSUMED", 10),
      Entry("m", "SALE_USE", 30),
      Entry("m", "SALE_VOID", 30),
      Entry("m", "SALE_RESTORE", 30),
      Entry("m", "RECEIVED", 500),
      Entry("m", "ADJUSTMENT", -4),
    ]);
    expect(used.toString()).toBe("40");
  });
});

describe("ElapsedDays", () => {
  const start = new Date("2026-11-01T00:00:00Z");
  const end = new Date("2026-11-15T00:00:00Z");

  it("counts the whole window once it has ended", () => {
    expect(ElapsedDays(start, end, new Date("2026-12-01T00:00:00Z"))).toBe(14);
  });

  it("stops at now for a running window", () => {
    expect(ElapsedDays(start, end, new Date("2026-11-08T12:00:00Z"))).toBe(7.5);
  });

  it("is never less than a day", () => {
    expect(ElapsedDays(start, end, new Date("2026-10-01T00:00:00Z"))).toBe(1);
    expect(ElapsedDays(start, end, new Date("2026-11-01T01:00:00Z"))).toBe(1);
  });
});

describe("DaysLeft", () => {
  it("divides what's on hand by the daily use", () => {
    expect(DaysLeft(D(100), D(8))?.toString()).toBe("12.5");
  });

  it("is null when nothing is used", () => {
    expect(DaysLeft(D(100), D(0))).toBeNull();
  });

  it("is 0 when nothing (or less) is left", () => {
    expect(DaysLeft(D(0), D(3))?.toString()).toBe("0");
    expect(DaysLeft(D(-5), D(3))?.toString()).toBe("0");
  });
});

describe("PackagingNeededForStock", () => {
  const products = [
    {
      cartonMaterialId: "crtA",
      packetMaterialId: "pktA",
      closingCartons: D(2.5),
    },
    {
      cartonMaterialId: "crtA",
      packetMaterialId: "pktA",
      closingCartons: D(1),
    },
    {
      cartonMaterialId: "crtB",
      packetMaterialId: "pktB",
      closingCartons: D(4),
    },
    {
      cartonMaterialId: "crtB",
      packetMaterialId: "pktB",
      closingCartons: D(-2),
    },
  ];

  it("needs 30 pkt per carton of the products packed in that packet", () => {
    expect(
      PackagingNeededForStock("PACKET", "pktA", products)?.toString(),
    ).toBe("105");
    expect(
      PackagingNeededForStock("PACKET", "pktB", products)?.toString(),
    ).toBe("120");
  });

  it("needs 1 crt per whole carton of the products shipped in that carton", () => {
    expect(
      PackagingNeededForStock("CARTON", "crtA", products)?.toString(),
    ).toBe("3");
    expect(
      PackagingNeededForStock("CARTON", "crtB", products)?.toString(),
    ).toBe("4");
  });

  it("is null for general materials", () => {
    expect(PackagingNeededForStock("GENERAL", "wax", products)).toBeNull();
  });
});

describe("ComputeProductionReport material analytics", () => {
  it("splits packaging use per trend bucket and per packet", () => {
    const report = Report({
      materialEntries: [
        Entry("crt", "SALE_USE", 2),
        Entry("pktA", "SALE_USE", 60),
        Entry("pktB", "SALE_USE", 15),
        Entry("pktB", "SALE_VOID", 15),
        Entry("pktA", "SALE_USE", 30, YESTERDAY),
        Entry("wax", "CONSUMED", 14),
      ],
    });
    const today = report.trend[report.trend.length - 1];
    expect(today.cartonsUsed).toBe("2");
    expect(today.packetsUsed).toBe("60");
    expect(today.waxUsedKg).toBe("14");
    // pktB netted to zero, so it's left out.
    expect(today.packetsByMaterial).toEqual([
      { materialId: "pktA", name: "Marel pkt", quantity: "60" },
    ]);
    const yesterday = report.trend[report.trend.length - 2];
    expect(yesterday.packetsUsed).toBe("30");
  });

  it("compares with the previous period", () => {
    const report = Report({
      materialEntries: [
        Entry("crt", "SALE_USE", 1, YESTERDAY),
        Entry("pktA", "SALE_USE", 30, YESTERDAY),
        Entry("wax", "CONSUMED", 7, YESTERDAY),
      ],
    });
    expect(report.previous).toEqual({
      periodLabel: report.trend[report.trend.length - 2].periodLabel,
      waxUsedKg: "7",
      cartonsUsed: "1",
      packetsUsed: "30",
    });
  });

  it("has no previous totals when a custom period is passed without one", () => {
    const report = ComputeProductionReport({
      granularity: "CUSTOM",
      periods: BuildPeriodWindow("DAY", NOW, 0, 3),
      period: BuildRangePeriod("2026-11-09", "2026-11-11"),
      offset: 0,
      materials: [],
      products: [],
      materialEntries: [],
      stockEntries: [],
    });
    expect(report.previous).toBeNull();
  });

  it("works out runway from the window's average daily use", () => {
    // 14-day window; at NOW (noon on day 14) 13.5 days have passed.
    // 108 pkt used in that time = 8 pkt/day; 200 on hand = 25 days.
    const report = Report({
      balances: { pktA: 200, crt: 50 },
      materialEntries: [Entry("pktA", "SALE_USE", 108)],
    });
    expect(report.windowDays).toBe(13.5);
    const packet = report.packaging.find((row) => row.materialId === "pktA");
    expect(packet?.avgDailyUse).toBe("8");
    expect(packet?.daysLeft).toBe("25");
    const carton = report.packaging.find((row) => row.materialId === "crt");
    expect(carton?.avgDailyUse).toBe("0");
    expect(carton?.daysLeft).toBeNull();
  });

  it("says how much packaging the finished goods on hand need", () => {
    // 35 kg of a Normal product = 5 crt on hand.
    const report = Report({ productBalanceKg: 35, balances: { pktA: 100 } });
    const byId = new Map(
      report.packaging.map((row) => [row.materialId, row.neededForStock]),
    );
    expect(byId.get("crt")).toBe("5");
    expect(byId.get("pktA")).toBe("150");
    expect(byId.get("pktB")).toBe("0");
    expect(report.materials[0].neededForStock).toBeNull();
    expect(report.products[0].packetMaterialId).toBe("pktA");
  });

  it("returns one daily point per day of the window", () => {
    const report = Report({
      materialEntries: [Entry("pktA", "SALE_USE", 30)],
    });
    expect(report.daily).toHaveLength(14);
    expect(report.daily[13]).toMatchObject({
      dateKey: "2026-11-11",
      packetsUsed: "30",
      cartonsUsed: "0",
    });
  });
});

describe("PreviousRangePeriod", () => {
  it("is the same number of days ending the day before", () => {
    const previous = PreviousRangePeriod("2026-11-08", "2026-11-14");
    const expected = BuildRangePeriod("2026-11-01", "2026-11-07");
    expect(previous.start).toEqual(expected.start);
    expect(previous.end).toEqual(expected.end);
    expect(previous.end).toEqual(
      BuildRangePeriod("2026-11-08", "2026-11-08").start,
    );
  });
});

describe("BuildDayBuckets", () => {
  it("is one bucket per day, even for a monthly window", () => {
    const months = BuildPeriodWindow("MONTH", NOW, 0, 2);
    const days = BuildDayBuckets(months[0].start, months[1].end);
    expect(days).toHaveLength(61); // Oct + Nov
    expect(days[0].key).toBe("2026-10-01");
    expect(days[60].key).toBe("2026-11-30");
  });
});
