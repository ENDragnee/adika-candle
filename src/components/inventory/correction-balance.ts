// What a quantity correction does to the balance on hand, for the
// correct-quantity dialog's warning before it is saved (docs/DECISIONS.md,
// "Correcting a mistyped quantity"). Pure, so the rule is tested without
// a browser.

// What the page passes the dialog: on hand now, and the item's name.
export interface CorrectionBalanceInput {
  quantity: number;
  itemName: string;
}

// `balance` is on hand now, `current` the figure the entry holds now and
// `next` the figure typed, all in the same unit (crt for stock, the
// material's unit otherwise). Corrections shift the balance by the
// difference, so on hand afterwards is balance + (next − current).
// `belowZero` is true only when the correction lowers the entry and that
// takes the balance under 0: stock still saves (the sales after it really
// happened), a material delivery is refused (MATERIAL_ALREADY_USED).
export interface CorrectionBalance {
  after: number;
  belowZero: boolean;
}

// Below this, a difference is float noise (fractional crt).
const EPSILON = 1e-9;

export function CorrectionBalanceAfter(
  balance: number | undefined,
  current: number,
  next: number | null,
): CorrectionBalance | null {
  if (balance === undefined || !Number.isFinite(balance)) return null;
  if (next === null || !Number.isFinite(next)) return null;
  const difference = next - current;
  const after = balance + difference;
  return {
    after: Math.abs(after) < EPSILON ? 0 : after,
    belowZero: difference < -EPSILON && after < -EPSILON,
  };
}
