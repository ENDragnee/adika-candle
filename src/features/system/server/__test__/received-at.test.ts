import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const settings = vi.hoisted(() => ({
  periodLock: { lockedThrough: null as string | null },
}));
vi.mock("../settings", () => ({
  GetSystemSettings: vi.fn(async () => settings),
}));

import { DomainError } from "@/lib/server/domain-error";
import { ResolveReceivedAt, ResolveSoldAt } from "../period-lock";

async function Rejection(promise: Promise<unknown>): Promise<DomainError> {
  try {
    await promise;
  } catch (error) {
    if (error instanceof DomainError) return error;
    throw error;
  }
  throw new Error("expected a rejection");
}

describe("ResolveReceivedAt", () => {
  beforeEach(() => {
    vi.useFakeTimers();
    // 2026-12-02 09:30 in Addis Ababa.
    vi.setSystemTime(new Date("2026-12-02T06:30:00Z"));
    settings.periodLock.lockedThrough = null;
  });
  afterEach(() => vi.useRealTimers());

  it("is now when no day is picked", async () => {
    expect(await ResolveReceivedAt(undefined)).toEqual(new Date());
  });

  it("refuses a future day", async () => {
    const error = await Rejection(ResolveReceivedAt("2026-12-03"));
    expect(error.status).toBe(400);
    expect(error.code).toBe("RECEIVED_DATE_IN_FUTURE");
  });

  it("refuses a day in a closed period", async () => {
    settings.periodLock.lockedThrough = "2026-11-30";
    const error = await Rejection(ResolveReceivedAt("2026-11-30"));
    expect(error.status).toBe(409);
    expect(error.code).toBe("PERIOD_LOCKED");
    await expect(ResolveReceivedAt("2026-12-01")).resolves.toBeInstanceOf(Date);
  });

  it("refuses moving an entry out of a closed period", async () => {
    settings.periodLock.lockedThrough = "2026-11-30";
    const error = await Rejection(
      ResolveReceivedAt("2026-12-01", new Date("2026-11-29T08:00:00Z")),
    );
    expect(error.code).toBe("PERIOD_LOCKED");
  });
});

describe("ResolveSoldAt", () => {
  beforeEach(() => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date("2026-12-02T06:30:00Z"));
    settings.periodLock.lockedThrough = null;
  });
  afterEach(() => vi.useRealTimers());

  it("is now when no day is picked", async () => {
    expect(await ResolveSoldAt(undefined)).toEqual(new Date());
  });

  it("refuses a future day with its own code", async () => {
    const error = await Rejection(ResolveSoldAt("2026-12-03"));
    expect(error.status).toBe(400);
    expect(error.code).toBe("SOLD_DATE_IN_FUTURE");
  });

  it("refuses a day in a closed period, naming a sale", async () => {
    settings.periodLock.lockedThrough = "2026-11-30";
    const error = await Rejection(ResolveSoldAt("2026-11-30"));
    expect(error.code).toBe("PERIOD_LOCKED");
    expect(error.message).toContain("a sale can't be dated");
  });
});
