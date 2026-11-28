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
  CreateCustomer,
  type CustomersQueryParams,
  FetchCustomer,
  FetchCustomers,
  UpdateCustomer,
} from "../services/customer.service";
import type {
  CreateCustomerInput,
  UpdateCustomerInput,
} from "../validators/customer.schema";

export function useCustomers(params: CustomersQueryParams = {}) {
  return useQuery({
    queryKey: qk.customers.list(params),
    queryFn: () => FetchCustomers(params),
    // The customer search keeps its last results while the next load.
    placeholderData: keepPreviousData,
  });
}

export function useCustomer(id: string) {
  return useQuery({
    queryKey: qk.customers.detail(id),
    queryFn: () => FetchCustomer(id),
    enabled: Boolean(id),
  });
}

export function useCreateCustomer() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (input: CreateCustomerInput) => CreateCustomer(input),
    onSuccess: () => {
      Invalidate(queryClient, "customer");
      toast.success("Customer added");
    },
    meta: { errorTitle: "Couldn't add customer" },
  });
}

export function useUpdateCustomer(id: string) {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (input: UpdateCustomerInput) => UpdateCustomer(id, input),
    onSuccess: () => {
      Invalidate(queryClient, "customer");
      toast.success("Customer updated");
    },
    meta: { errorTitle: "Couldn't save customer" },
  });
}
