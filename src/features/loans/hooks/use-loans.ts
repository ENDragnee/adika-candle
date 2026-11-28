"use client";

import {
  keepPreviousData,
  useMutation,
  useQuery,
  useQueryClient,
} from "@tanstack/react-query";
import { toast } from "sonner";
import type { PaginationParams } from "@/lib/pagination";
import { Invalidate } from "@/lib/query-invalidation";
import { qk } from "@/lib/query-keys";
import {
  CreateLoanTransaction,
  FetchLoanAccounts,
  FetchLoanTransactions,
  type LoanAccountsQueryParams,
} from "../services/loan.service";
import type { CreateLoanTransactionInput } from "../validators/loan.schema";

export function useLoanAccounts(params: LoanAccountsQueryParams = {}) {
  return useQuery({
    queryKey: qk.loans.accounts(params),
    queryFn: () => FetchLoanAccounts(params),
    placeholderData: keepPreviousData,
  });
}

export function useLoanTransactions(
  accountId: string,
  params: PaginationParams = {},
) {
  return useQuery({
    queryKey: qk.loans.transactions(accountId, params),
    queryFn: () => FetchLoanTransactions(accountId, params),
    placeholderData: keepPreviousData,
    enabled: Boolean(accountId),
  });
}

export function useCreateLoanTransaction(accountId: string) {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (input: CreateLoanTransactionInput) =>
      CreateLoanTransaction(accountId, input),
    onSuccess: () => {
      Invalidate(queryClient, "loan");
      toast.success("Saved to the customer's account");
    },
    meta: { errorTitle: "Couldn't record loan activity" },
  });
}
