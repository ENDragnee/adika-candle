import { describe, expect, it } from "vitest";
import { StartOfBusinessDate } from "../business-time";
import {
  DatedByReceipt,
  EffectiveDate,
  IsFutureDateKey,
  LatestEffectiveDates,
  ReceivedAtFromDateKey,
  ReceivedDateSchema,
  ReceivedSinceWhere,
  ReceivedSuffix,
  TodayDateKey,
} from "../received-date";

// 2026-12-02 09:30 in Addis Ababa (UTC+3).
const NOW = new Date("2026-12-02T06:30:00Z");

describe("received date", () => {
  it("names today in the business zone", () => {
    expect(TodayDateKey(NOW)).toBe("2026-12-02");
    // 23:30 UTC on the 1st is already the 2nd in Addis Ababa.
    expect(TodayDateKey(new Date("2026-12-01T23:30:00Z"))).toBe("2026-12-02");
  });

  it("keeps the real time for today and starts an earlier day at midnight", () => {
    expect(ReceivedAtFromDateKey(undefined, NOW)).toBe(NOW);
    expect(ReceivedAtFromDateKey("2026-12-02", NOW)).toBe(NOW);
    expect(ReceivedAtFromDateKey("2026-11-30", NOW)).toEqual(
      StartOfBusinessDate("2026-11-30"),
    );
  });

  it("flags only days after today as future", () => {
    expect(IsFutureDateKey("2026-12-03", NOW)).toBe(true);
    expect(IsFutureDateKey("2026-12-02", NOW)).toBe(false);
    expect(IsFutureDateKey("2026-11-01", NOW)).toBe(false);
  });

  it("files an entry under its received day, else when it was recorded", () => {
    const createdAt = new Date("2026-12-02T06:00:00Z");
    const receivedAt = new Date("2026-11-30T21:00:00Z");
    expect(EffectiveDate({ receivedAt, createdAt })).toBe(receivedAt);
    expect(EffectiveDate({ receivedAt: null, createdAt })).toBe(createdAt);
  });

  it("re-dates entries for reports without touching anything else", () => {
    const createdAt = new Date("2026-12-02T06:00:00Z");
    const receivedAt = new Date("2026-11-30T21:00:00Z");
    const [late, live] = DatedByReceipt([
      { id: "a", receivedAt, createdAt },
      { id: "b", receivedAt: null, createdAt },
    ]);
    expect(late).toEqual({ id: "a", receivedAt, createdAt: receivedAt });
    expect(live).toEqual({ id: "b", receivedAt: null, createdAt });
  });

  it("filters by received day, falling back to createdAt", () => {
    const since = new Date("2026-12-01T21:00:00Z");
    expect(ReceivedSinceWhere(since)).toEqual({
      OR: [
        { receivedAt: { gte: since } },
        { receivedAt: null, soldAt: { gte: since } },
        { receivedAt: null, soldAt: null, createdAt: { gte: since } },
      ],
    });
  });

  it("takes the latest effective date per key across dated and undated maxima", () => {
    const nov28 = new Date("2026-11-28T06:00:00Z");
    const nov30 = new Date("2026-11-30T21:00:00Z");
    const dec2 = new Date("2026-12-02T06:00:00Z");
    const latest = LatestEffectiveDates(
      [
        { key: "late", at: nov30 },
        { key: "old", at: nov28 },
        { key: "dated", at: dec2 },
      ],
      [
        { key: "late", at: nov28 },
        { key: "old", at: dec2 },
        { key: "none", at: null },
      ],
    );
    expect(latest.get("late")).toBe(nov30);
    expect(latest.get("old")).toBe(dec2);
    expect(latest.get("dated")).toBe(dec2);
    expect(latest.has("none")).toBe(false);
  });

  it("accepts only YYYY-MM-DD", () => {
    expect(ReceivedDateSchema.safeParse("2026-11-30").success).toBe(true);
    expect(ReceivedDateSchema.safeParse("30/11/2026").success).toBe(false);
    expect(ReceivedDateSchema.safeParse("").success).toBe(false);
  });

  it("mentions the received day in activity messages only when it differs", () => {
    const createdAt = "2026-12-02T06:00:00.000Z";
    expect(ReceivedSuffix(null, createdAt)).toBe("");
    expect(ReceivedSuffix("2026-12-02T05:00:00.000Z", createdAt)).toBe("");
    expect(ReceivedSuffix("2026-11-30T21:00:00.000Z", createdAt)).toBe(
      ", received 1 Dec 2026",
    );
  });
});
