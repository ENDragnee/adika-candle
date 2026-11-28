"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import type { PaginationParams } from "@/lib/pagination";
import { Invalidate } from "@/lib/query-invalidation";
import { qk } from "@/lib/query-keys";
import { FetchProductCosts, SetNewProductCost } from "../services/cost.service";
import type { SetNewCostInput } from "../validators/cost.schema";

export function useProductCosts(
  productId: string,
  params: PaginationParams = {},
) {
  return useQuery({
    queryKey: qk.products.costs(productId, params),
    queryFn: () => FetchProductCosts(productId, params),
    enabled: Boolean(productId),
  });
}

export function useSetNewProductCost(productId: string) {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (input: SetNewCostInput) => SetNewProductCost(productId, input),
    onSuccess: () => {
      // The product, its history, margins and "no price/cost" attention
      // items depend on this.
      Invalidate(queryClient, "pricing");
      toast.success("New cost set");
    },
    meta: { errorTitle: "Couldn't set new cost" },
  });
}
