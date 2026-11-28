"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import type { PaginationParams } from "@/lib/pagination";
import { Invalidate } from "@/lib/query-invalidation";
import { qk } from "@/lib/query-keys";
import {
  FetchProductPrices,
  SetNewProductPrice,
} from "../services/price.service";
import type { SetNewPriceInput } from "../validators/price.schema";

export function useProductPrices(
  productId: string,
  params: PaginationParams = {},
) {
  return useQuery({
    queryKey: qk.products.prices(productId, params),
    queryFn: () => FetchProductPrices(productId, params),
    enabled: Boolean(productId),
  });
}

export function useSetNewProductPrice(productId: string) {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (input: SetNewPriceInput) =>
      SetNewProductPrice(productId, input),
    onSuccess: () => {
      // The product, its history, margins and "no price/cost" attention
      // items depend on this.
      Invalidate(queryClient, "pricing");
      toast.success("New price set");
    },
    meta: { errorTitle: "Couldn't set new price" },
  });
}
