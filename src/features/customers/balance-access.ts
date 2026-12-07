// Who may see customer account money: what each customer owes or has in
// credit, and the account history (repayments, advances, on-account sale
// amounts, credit redeemed). The Inventory Manager doesn't hold this
// (2026-12-07). They still record payments and on-account sales; the
// system applies them and spends credit on its own, they just never see
// the figures. The API leaves `loanBalance` and a new transaction's
// `balanceAfter` / `change` out (null) and refuses the account history.
// See docs/DECISIONS.md. Client-safe — no server imports.
export const BALANCE_PERMISSION = "customer:balance";

export function CanSeeBalance(permissions: readonly string[] | undefined) {
  return permissions?.includes(BALANCE_PERMISSION) ?? false;
}
