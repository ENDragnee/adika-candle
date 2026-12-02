import { describe, expect, it } from "vitest";
import { StartOfBusinessDate } from "../business-time";
import {
  EffectiveDate,
  IsFutureDateKey,
  ReceivedAtFromDateKey,
  ReceivedDateSchema,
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
