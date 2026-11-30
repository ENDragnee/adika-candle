import { describe, expect, it } from "vitest";
import { CompareLatestFirst } from "../notification-order";

describe("CompareLatestFirst", () => {
  it("puts the later time first, across ISO strings and epoch ms", () => {
    const times = [
      "2026-11-28T08:00:00.000Z",
      Date.parse("2026-11-30T08:00:00.000Z"),
      null,
      "2026-11-29T08:00:00.000Z",
    ];
    expect([...times].sort(CompareLatestFirst)).toEqual([
      Date.parse("2026-11-30T08:00:00.000Z"),
      "2026-11-29T08:00:00.000Z",
      "2026-11-28T08:00:00.000Z",
      null,
    ]);
  });
});
