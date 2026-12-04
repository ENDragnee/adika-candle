import { describe, expect, it } from "vitest";
import { Prisma } from "@/generated/prisma/client";
import {
  MatchWaxToAccepts,
  type UnlinkedAccept,
  type UnlinkedWax,
} from "../wax-link-backfill";

const D = (value: number) => new Prisma.Decimal(value);
const At = (ms: number) => new Date(Date.UTC(2026, 10, 30, 18, 36, 39) + ms);

function Accept(overrides: Partial<UnlinkedAccept> = {}): UnlinkedAccept {
  return {
    id: "accept",
    productName: "Marel",
    createdById: "u1",
    quantityKg: D(700),
    createdAt: At(0),
    ...overrides,
  };
}

function Wax(overrides: Partial<UnlinkedWax> = {}): UnlinkedWax {
  return {
    id: "wax",
    note: "Made 100 crt of Marel",
    createdById: "u1",
    quantityKg: D(700),
    createdAt: At(12),
    ...overrides,
  };
}

describe("MatchWaxToAccepts", () => {
  it("links the wax an accept used in the same transaction", () => {
    expect(MatchWaxToAccepts([Accept()], [Wax()])).toEqual({
      links: [{ waxEntryId: "wax", stockEntryId: "accept" }],
      left: 0,
    });
  });

  it("matches product names with spaces", () => {
    const result = MatchWaxToAccepts(
      [Accept({ productName: "Big Plus" })],
      [Wax({ note: "Made 2.5 crt of Big Plus" })],
    );
    expect(result.links).toHaveLength(1);
  });

  it.each([
    ["another product", { note: "Made 100 crt of Plus" }],
    ["another user", { createdById: "u2" }],
    ["another quantity", { quantityKg: D(693) }],
    ["too far apart", { createdAt: At(5000) }],
    ["a note not from accepting stock", { note: "Used for testing" }],
    ["no note", { note: null }],
  ])("leaves %s unlinked", (_label, overrides) => {
    expect(MatchWaxToAccepts([Accept()], [Wax(overrides)])).toEqual({
      links: [],
      left: 1,
    });
  });

  it("skips a wax entry that matches two accepts", () => {
    const result = MatchWaxToAccepts(
      [Accept({ id: "a1" }), Accept({ id: "a2", createdAt: At(5) })],
      [Wax()],
    );
    expect(result).toEqual({ links: [], left: 1 });
  });

  it("skips an accept that two wax entries match", () => {
    const result = MatchWaxToAccepts(
      [Accept()],
      [Wax({ id: "w1" }), Wax({ id: "w2", createdAt: At(20) })],
    );
    expect(result).toEqual({ links: [], left: 2 });
  });

  it("links each pair when several accepts are far enough apart", () => {
    const result = MatchWaxToAccepts(
      [Accept({ id: "a1" }), Accept({ id: "a2", createdAt: At(60_000) })],
      [Wax({ id: "w1" }), Wax({ id: "w2", createdAt: At(60_010) })],
    );
    expect(result.links).toEqual([
      { waxEntryId: "w1", stockEntryId: "a1" },
      { waxEntryId: "w2", stockEntryId: "a2" },
    ]);
    expect(result.left).toBe(0);
  });
});
