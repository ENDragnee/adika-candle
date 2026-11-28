"use client";

import {
  keepPreviousData,
  useMutation,
  useQuery,
  useQueryClient,
} from "@tanstack/react-query";
import { toast } from "sonner";
import type { Paginated } from "@/lib/pagination";
import { Invalidate } from "@/lib/query-invalidation";
import { qk } from "@/lib/query-keys";
import {
  CreateProduct,
  FetchProduct,
  FetchProducts,
  type ProductsQueryParams,
  UpdateProduct,
} from "../services/product.service";
import type {
  CreateProductInput,
  ProductDTO,
  UpdateProductInput,
} from "../validators/product.schema";

// Module-level, so React Query only re-runs it when the data changes.
function SelectActive(page: Paginated<ProductDTO>): ProductDTO[] {
  return page.data.filter((product) => product.isActive);
}

export function useProducts(params: ProductsQueryParams = {}) {
  return useQuery({
    queryKey: qk.products.list(params),
    queryFn: () => FetchProducts(params),
    placeholderData: keepPreviousData,
  });
}

// The Record Sale and Accept Stock pickers: active products only. Same
// query (and cache) as useProducts with the same params.
export function useActiveProducts(params: ProductsQueryParams = {}) {
  return useQuery({
    queryKey: qk.products.list(params),
    queryFn: () => FetchProducts(params),
    select: SelectActive,
  });
}

export function useProduct(id: string) {
  return useQuery({
    queryKey: qk.products.detail(id),
    queryFn: () => FetchProduct(id),
    enabled: Boolean(id),
  });
}

export function useCreateProduct() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (input: CreateProductInput) => CreateProduct(input),
    onSuccess: () => {
      // Creating a product makes its packet and alert level.
      Invalidate(queryClient, "product");
      toast.success("Product added");
    },
    meta: { errorTitle: "Couldn't add product" },
  });
}

export function useUpdateProduct(id: string) {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (input: UpdateProductInput) => UpdateProduct(id, input),
    onSuccess: () => {
      // Renaming a product renames its packet; its alert level feeds
      // stock lists, alerts and Stock Health.
      Invalidate(queryClient, "product");
      toast.success("Product updated");
    },
    meta: { errorTitle: "Couldn't save product" },
  });
}
