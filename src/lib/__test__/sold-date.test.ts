import { describe, expect, it } from "vitest";
import { StartOfBusinessDate } from "../business-time";
import { DatedByReceipt, EffectiveDate } from "../received-date";
import { SoldBetweenWhere, SoldOnDaysWhere, SoldSuffix } from "../sold-date";

describe("sold date", () => {
  it("files a sale under its sold day, else when it was recorded", () => {
    const createdAt = new Date("2026-12-02T06:30:00Z");
    const soldAt = StartOfBusinessDate("2026-11-30");
    expect(EffectiveDate({ soldAt, createdAt })).toBe(soldAt);
    expect(EffectiveDate({ soldAt: null, createdAt })).toBe(createdAt);
    expect(DatedByReceipt([{ soldAt, createdAt }])[0].createdAt).toBe(soldAt);
  });

  it("filters by sold day, falling back to createdAt", () => {
    const gte = StartOfBusinessDate("2026-11-30");
    const lt = StartOfBusinessDate("2026-12-01");
    expect(SoldBetweenWhere({ gte, lt })).toEqual({
      OR: [{ soldAt: { gte, lt } }, { soldAt: null, createdAt: { gte, lt } }],
    });
    expect(SoldBetweenWhere({ gte })).toEqual({
      OR: [{ soldAt: { gte } }, { soldAt: null, createdAt: { gte } }],
    });
  });

  it("turns inclusive days into a half-open range", () => {
    expect(SoldOnDaysWhere()).toBeNull();
    const gte = StartOfBusinessDate("2026-11-30");
    const lt = StartOfBusinessDate("2026-12-02");
    expect(SoldOnDaysWhere("2026-11-30", "2026-12-01")).toEqual(
      SoldBetweenWhere({ gte, lt }),
    );
  });

  it("names the sold day only when it differs from the recorded day", () => {
    const createdAt = "2026-12-02T06:30:00.000Z";
    expect(SoldSuffix(null, createdAt)).toBe("");
    expect(SoldSuffix(createdAt, createdAt)).toBe("");
    expect(SoldSuffix("2026-11-29T21:00:00.000Z", createdAt)).toMatch(
      /^, sold 30 Nov 2026$/,
    );
  });
});
