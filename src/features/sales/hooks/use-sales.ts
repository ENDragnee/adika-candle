"use client";

import {
  keepPreviousData,
  useMutation,
  useQuery,
  useQueryClient,
} from "@tanstack/react-query";
import { toast } from "sonner";
import { Invalidate } from "@/lib/query-invalidation";
import { qk } from "@/lib/query-keys";
import {
  ChangeSoldDate,
  CreateSale,
  FetchSale,
  FetchSales,
  RestoreSale,
  type SalesQueryParams,
  VoidSale,
} from "../services/sale.service";
import type {
  CreateSaleInput,
  RestoreSaleInput,
  VoidSaleInput,
} from "../validators/sale.schema";

export function useSales(query?: SalesQueryParams) {
  return useQuery({
    queryKey: qk.sales.list(query),
    queryFn: () => FetchSales(query),
    // Keep the current rows on screen while a new filter/page loads.
    placeholderData: keepPreviousData,
  });
}

export function useSale(id: string) {
  return useQuery({
    queryKey: qk.sales.detail(id),
    queryFn: () => FetchSale(id),
    enabled: Boolean(id),
  });
}

// Errors are left to the caller: the Record Sale dialog handles the
// INSUFFICIENT_STOCK answer itself (it asks the user to confirm), shows
// INSUFFICIENT_PACKAGING inline (a hard block) and toasts everything else.
export function useCreateSale() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (input: CreateSaleInput) => CreateSale(input),
    // RecordSaleForm turns INSUFFICIENT_STOCK into its own confirm prompt
    // and reports every other failure through NotifyError itself.
    meta: { silentError: true },
    onSuccess: () => {
      Invalidate(queryClient, "sale");
      toast.success("Sale recorded");
    },
  });
}

export function useRestoreSale(id: string) {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (input: RestoreSaleInput) => RestoreSale(id, input),
    onSuccess: (sale) => {
      Invalidate(queryClient, "sale");
      toast.success(`Sale ${sale.referenceCode} restored`);
    },
    meta: { errorTitle: "Couldn't restore sale" },
  });
}

export function useChangeSoldDate(id: string) {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (soldDate: string) => ChangeSoldDate(id, { soldDate }),
    onSuccess: (sale) => {
      Invalidate(queryClient, "sale");
      toast.success(`Sale ${sale.referenceCode} redated`);
    },
    meta: { errorTitle: "Couldn't change the sold date" },
  });
}

export function useVoidSale(id: string) {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (input: VoidSaleInput) => VoidSale(id, input),
    onSuccess: (sale) => {
      Invalidate(queryClient, "sale");
      toast.success(`Sale ${sale.referenceCode} voided`);
    },
    meta: { errorTitle: "Couldn't void sale" },
  });
}
