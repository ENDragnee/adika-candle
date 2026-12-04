import { describe, expect, it } from "vitest";
import { CorrectionBalanceAfter } from "../correction-balance";

describe("CorrectionBalanceAfter", () => {
  it("moves the balance by the difference", () => {
    // 10 on hand; the entry said 50, it was 45.
    expect(CorrectionBalanceAfter(10, 50, 45)).toEqual({
      after: 5,
      belowZero: false,
    });
    // Raising it never goes below zero on its own account.
    expect(CorrectionBalanceAfter(10, 5, 50)).toEqual({
      after: 55,
      belowZero: false,
    });
  });

  it("flags lowering it past what is on hand", () => {
    // Accepted 50 by mistake (meant 5), 48 already sold: 2 on hand.
    expect(CorrectionBalanceAfter(2, 50, 5)).toEqual({
      after: -43,
      belowZero: true,
    });
  });

  it("allows landing exactly on zero", () => {
    expect(CorrectionBalanceAfter(3, 10, 7)).toEqual({
      after: 0,
      belowZero: false,
    });
    // Fractional crt: float noise is still zero.
    expect(CorrectionBalanceAfter(0.3, 0.6, 0.3)).toEqual({
      after: 0,
      belowZero: false,
    });
  });

  it("does not blame a correction for a balance already negative", () => {
    // Already −4 (an oversell); raising the entry is not a new problem.
    expect(CorrectionBalanceAfter(-4, 5, 6)).toEqual({
      after: -3,
      belowZero: false,
    });
    // Lowering it makes it worse, so it is flagged.
    expect(CorrectionBalanceAfter(-4, 6, 5)?.belowZero).toBe(true);
  });

  it("says nothing without a balance or a valid figure", () => {
    expect(CorrectionBalanceAfter(undefined, 5, 4)).toBeNull();
    expect(CorrectionBalanceAfter(Number.NaN, 5, 4)).toBeNull();
    expect(CorrectionBalanceAfter(10, 5, null)).toBeNull();
    expect(CorrectionBalanceAfter(10, 5, Number.NaN)).toBeNull();
  });
});
