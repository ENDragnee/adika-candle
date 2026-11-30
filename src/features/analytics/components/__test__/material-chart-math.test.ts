import { describe, expect, it } from "vitest";
import {
  CalendarLayout,
  FlowBandPath,
  FlowLayout,
  FoldSeries,
  HeatLevel,
  PacketCartonBalance,
  RunwayFraction,
  RunwayStatusFor,
  SortByRunway,
  SparkPath,
  Squarify,
  StackSegments,
  TooltipLeft,
  WaterfallSteps,
} from "../material-chart-math";

describe("RunwayStatusFor", () => {
  it("is critical under 7 days, a warning under 14, good after", () => {
    expect(RunwayStatusFor(0)).toBe("critical");
    expect(RunwayStatusFor(6.9)).toBe("critical");
    expect(RunwayStatusFor(7)).toBe("warning");
    expect(RunwayStatusFor(13.9)).toBe("warning");
    expect(RunwayStatusFor(14)).toBe("good");
  });

  it("is idle when nothing was used", () => {
    expect(RunwayStatusFor(null)).toBe("idle");
  });
});

describe("SortByRunway", () => {
  it("puts the soonest to run out first and idle materials last", () => {
    const sorted = SortByRunway([
      { name: "b", daysLeft: null },
      { name: "c", daysLeft: 20 },
      { name: "a", daysLeft: null },
      { name: "d", daysLeft: 3 },
    ]);
    expect(sorted.map((row) => row.name)).toEqual(["d", "c", "a", "b"]);
  });
});

describe("RunwayFraction", () => {
  it("scales days left and caps at full", () => {
    expect(RunwayFraction(15, 30)).toBe(0.5);
    expect(RunwayFraction(90, 30)).toBe(1);
    expect(RunwayFraction(-1, 30)).toBe(0);
    expect(RunwayFraction(null, 30)).toBe(1);
  });
});

describe("PacketCartonBalance", () => {
  it("counts whole cartons the packets fill", () => {
    expect(PacketCartonBalance(365, 10)).toEqual({
      covers: 12,
      status: "spare",
    });
    expect(PacketCartonBalance(300, 10)).toEqual({
      covers: 10,
      status: "even",
    });
    expect(PacketCartonBalance(299, 10)).toEqual({
      covers: 9,
      status: "short",
    });
    expect(PacketCartonBalance(-30, 0)).toEqual({ covers: 0, status: "even" });
  });
});

describe("WaterfallSteps", () => {
  it("walks opening to closing through each change", () => {
    const steps = WaterfallSteps({
      opening: 100,
      received: 50,
      used: 70,
      adjusted: -5,
      closing: 75,
    });
    expect(steps.map((step) => [step.key, step.from, step.to])).toEqual([
      ["opening", 0, 100],
      ["received", 100, 150],
      ["used", 150, 80],
      ["count", 80, 75],
      ["closing", 0, 75],
    ]);
    expect(steps[2].kind).toBe("down");
    expect(steps[3].value).toBe(-5);
  });

  it("leaves the count step out when nothing was corrected", () => {
    const steps = WaterfallSteps({
      opening: 10,
      received: 0,
      used: 4,
      adjusted: 0,
      closing: 6,
    });
    expect(steps.map((step) => step.key)).toEqual([
      "opening",
      "received",
      "used",
      "closing",
    ]);
  });
});

describe("Squarify", () => {
  const bounds = { x: 0, y: 0, width: 600, height: 400 };
  const items = [6, 6, 4, 3, 2, 2, 1].map((value, index) => ({
    key: `k${index}`,
    value,
  }));
  const tiles = Squarify(items, (item) => item.value, bounds);

  it("gives every item an area proportional to its value", () => {
    const total = 24;
    for (const tile of tiles) {
      expect(tile.width * tile.height).toBeCloseTo(
        (tile.item.value / total) * 600 * 400,
        6,
      );
    }
  });

  it("fills the bounds without overlap", () => {
    const area = tiles.reduce((sum, tile) => sum + tile.width * tile.height, 0);
    expect(area).toBeCloseTo(600 * 400, 6);
    for (const tile of tiles) {
      expect(tile.x).toBeGreaterThanOrEqual(-1e-9);
      expect(tile.y).toBeGreaterThanOrEqual(-1e-9);
      expect(tile.x + tile.width).toBeLessThanOrEqual(600 + 1e-9);
      expect(tile.y + tile.height).toBeLessThanOrEqual(400 + 1e-9);
    }
    for (let i = 0; i < tiles.length; i++) {
      for (let j = i + 1; j < tiles.length; j++) {
        const a = tiles[i];
        const b = tiles[j];
        const overlapX =
          Math.min(a.x + a.width, b.x + b.width) - Math.max(a.x, b.x);
        const overlapY =
          Math.min(a.y + a.height, b.y + b.height) - Math.max(a.y, b.y);
        expect(overlapX <= 1e-9 || overlapY <= 1e-9).toBe(true);
      }
    }
  });

  it("matches the paper's first row (6, 6 stacked on the left)", () => {
    expect(tiles[0].x).toBe(0);
    expect(tiles[1].x).toBe(0);
    expect(tiles[0].width).toBeCloseTo(300, 6);
    expect(tiles[0].height).toBeCloseTo(200, 6);
  });

  it("drops items with no value and handles empty input", () => {
    const some = Squarify(
      [
        { key: "a", value: 0 },
        { key: "b", value: 5 },
      ],
      (item) => item.value,
      bounds,
    );
    expect(some).toHaveLength(1);
    expect(some[0]).toMatchObject({ x: 0, y: 0, width: 600, height: 400 });
    expect(Squarify([], () => 1, bounds)).toEqual([]);
  });
});

describe("FlowLayout", () => {
  const links = [
    { source: "wax", target: "produced", value: 10 },
    { source: "crt", target: "sold", value: 6 },
    { source: "pkt", target: "sold", value: 4 },
    { source: "none", target: "sold", value: 0 },
  ];
  const { nodes, bands } = FlowLayout(links, 120, 10);

  it("sizes nodes by their total on one scale", () => {
    const byKey = new Map(
      nodes.map((node) => [`${node.column}:${node.key}`, node]),
    );
    // Left column: 3 nodes, 2 gaps → 100 px for 20 units.
    expect(byKey.get("0:wax")?.height).toBe(50);
    expect(byKey.get("0:crt")?.y).toBe(60);
    expect(byKey.get("1:sold")?.height).toBe(50);
    expect(byKey.has("0:none")).toBe(false);
  });

  it("stacks bands into their target in order", () => {
    const crt = bands.find((band) => band.source === "crt");
    const pkt = bands.find((band) => band.source === "pkt");
    expect(crt?.targetY).toBe(60);
    expect(pkt?.targetY).toBe(90);
    expect(pkt?.thickness).toBe(20);
  });

  it("draws a closed ribbon path", () => {
    const path = FlowBandPath(bands[0], 0, 100);
    expect(path.startsWith("M0,0")).toBe(true);
    expect(path.endsWith("Z")).toBe(true);
  });
});

describe("CalendarLayout", () => {
  it("puts Monday on top and starts a column per week", () => {
    // A week of consecutive days from Wednesday 2026-11-11.
    const run = Array.from({ length: 7 }, (_, index) => ({
      dateKey: `2026-11-${String(11 + index).padStart(2, "0")}`,
    }));
    const { cells, columns } = CalendarLayout(run);
    expect(cells[0]).toMatchObject({ column: 0, row: 2 });
    expect(cells[4]).toMatchObject({ column: 0, row: 6 }); // Sun 15
    expect(cells[5]).toMatchObject({ column: 1, row: 0 }); // Mon 16
    expect(columns).toBe(2);
  });

  it("is empty for no days", () => {
    expect(CalendarLayout([])).toEqual({ cells: [], columns: 0 });
  });
});

describe("HeatLevel", () => {
  it("buckets into 0 (none) and four steps", () => {
    expect(HeatLevel(0, 100)).toBe(0);
    expect(HeatLevel(-3, 100)).toBe(0);
    expect(HeatLevel(1, 100)).toBe(1);
    expect(HeatLevel(50, 100)).toBe(2);
    expect(HeatLevel(100, 100)).toBe(4);
    expect(HeatLevel(5, 0)).toBe(0);
  });
});

describe("TooltipLeft", () => {
  it("follows the anchor inside the box", () => {
    expect(TooltipLeft(200, 128, 800)).toBe(200);
  });

  it("keeps the tooltip off both edges", () => {
    expect(TooltipLeft(6, 128, 800)).toBe(64);
    expect(TooltipLeft(796, 128, 800)).toBe(736);
  });

  it("centers in a box narrower than the tooltip", () => {
    expect(TooltipLeft(34, 128, 42)).toBe(21);
  });
});

describe("StackSegments", () => {
  it("stacks in order and draws negatives as nothing", () => {
    expect(
      StackSegments([
        { key: "a", value: 3 },
        { key: "b", value: -2 },
        { key: "c", value: 4 },
      ]),
    ).toEqual([
      { key: "a", value: 3, from: 0, to: 3 },
      { key: "b", value: -2, from: 3, to: 3 },
      { key: "c", value: 4, from: 3, to: 7 },
    ]);
  });
});

describe("FoldSeries", () => {
  it("keeps everything that fits", () => {
    expect(FoldSeries([{ key: "a", total: 1 }], 6)).toEqual({
      kept: ["a"],
      folded: [],
    });
  });

  it("folds the smallest into Other, keeping the original order", () => {
    const totals = ["a", "b", "c", "d"].map((key, index) => ({
      key,
      total: [5, 1, 9, 2][index],
    }));
    expect(FoldSeries(totals, 3)).toEqual({
      kept: ["a", "c"],
      folded: ["b", "d"],
    });
  });
});

describe("SparkPath", () => {
  it("spans the box, low values at the bottom", () => {
    expect(SparkPath([0, 10], 100, 20)).toBe("M0.00,20.00 L100.00,0.00");
  });

  it("draws flat data along the middle", () => {
    expect(SparkPath([3, 3, 3], 100, 20)).toBe(
      "M0.00,10.00 L50.00,10.00 L100.00,10.00",
    );
  });

  it("is empty with no values", () => {
    expect(SparkPath([], 100, 20)).toBe("");
  });
});
