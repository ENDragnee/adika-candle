import { z } from "zod";
import type { Customer, LoanAccount } from "@/generated/prisma/client";
import { ListQuerySchema } from "@/lib/list-query";

export const CustomerSchema = z.object({
  id: z.string(),
  name: z.string(),
  phone: z.string().nullable(),
  location: z.string().nullable(),
  isActive: z.boolean(),
  loanAccountId: z.string(),
  // + owes us, − credit with us. Null for callers without
  // customer:balance (../balance-access.ts).
  loanBalance: z.string().nullable(),
  createdAt: z.iso.datetime(),
  updatedAt: z.iso.datetime(),
});

export type CustomerDTO = z.infer<typeof CustomerSchema>;

export const CustomerListResponseSchema = z.array(CustomerSchema);

// Server-side name filter — customer-list.tsx's search box used to
// filter client-side, which silently broke once results are paginated
// (search would only ever see the current page's rows). See
// docs/DECISIONS.md.
export const CUSTOMER_SORT_KEYS = ["name", "balance"] as const;

export const CustomerQuerySchema = ListQuerySchema(CUSTOMER_SORT_KEYS, "name");

export type CustomerQuery = z.input<typeof CustomerQuerySchema>;

export const CreateCustomerInputSchema = z.object({
  name: z.string().trim().min(1, "Name is required").max(160),
  phone: z.string().trim().max(40).optional(),
  location: z.string().trim().max(120).optional(),
});

export type CreateCustomerInput = z.infer<typeof CreateCustomerInputSchema>;

export const UpdateCustomerInputSchema = z.object({
  name: z.string().trim().min(1, "Name is required").max(160).optional(),
  phone: z.string().trim().max(40).optional(),
  location: z.string().trim().max(120).optional(),
  isActive: z.boolean().optional(),
});

export type UpdateCustomerInput = z.infer<typeof UpdateCustomerInputSchema>;

type CustomerWithLoanAccount = Customer & { loanAccount: LoanAccount | null };

// loanAccount is never actually null in practice — POST /api/v1/customers
// creates it in the same transaction as the Customer row (see
// docs/DECISIONS.md, "Customer always gets a LoanAccount at creation
// time") — but the relation is still optional in the schema, so this stays
// defensive rather than asserting non-null.
//
// `showBalance` is CanSeeBalance(session permissions). Required, so no
// route can forget it and show balances to the Inventory Manager.
export function ToCustomerDTO(
  customer: CustomerWithLoanAccount,
  showBalance: boolean,
): CustomerDTO {
  return {
    id: customer.id,
    name: customer.name,
    phone: customer.phone,
    location: customer.location,
    isActive: customer.isActive,
    loanAccountId: customer.loanAccount?.id ?? "",
    loanBalance: showBalance
      ? (customer.loanAccount?.balance ?? 0).toString()
      : null,
    createdAt: customer.createdAt.toISOString(),
    updatedAt: customer.updatedAt.toISOString(),
  };
}

export const WITH_LOAN_ACCOUNT_INCLUDE = {
  loanAccount: true,
} as const;
