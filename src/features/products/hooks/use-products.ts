"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import {
  CreateProduct,
  FetchProduct,
  FetchProducts,
  type ProductsQueryParams,
  UpdateProduct,
} from "../services/product.service";
import type {
  CreateProductInput,
  UpdateProductInput,
} from "../validators/product.schema";

export const PRODUCTS_QUERY_KEY = ["products"] as const;
export const productsQueryKey = (params: ProductsQueryParams) =>
  ["products", params] as const;
export const productQueryKey = (id: string) => ["products", id] as const;

export function useProducts(params: ProductsQueryParams = {}) {
  return useQuery({
    queryKey: productsQueryKey(params),
    queryFn: () => FetchProducts(params),
  });
}

export function useProduct(id: string) {
  return useQuery({
    queryKey: productQueryKey(id),
    queryFn: () => FetchProduct(id),
    enabled: Boolean(id),
  });
}

export function useCreateProduct() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (input: CreateProductInput) => CreateProduct(input),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: PRODUCTS_QUERY_KEY });
      // Creating or renaming a product makes or renames its packet.
      queryClient.invalidateQueries({ queryKey: ["raw-materials"] });
      queryClient.invalidateQueries({ queryKey: ["stock"] });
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
      queryClient.invalidateQueries({ queryKey: PRODUCTS_QUERY_KEY });
      // Creating or renaming a product makes or renames its packet.
      queryClient.invalidateQueries({ queryKey: ["raw-materials"] });
      queryClient.invalidateQueries({ queryKey: productQueryKey(id) });
      // The alert level feeds stock lists, alerts and Stock Health.
      queryClient.invalidateQueries({ queryKey: ["stock"] });
      queryClient.invalidateQueries({ queryKey: ["analytics"] });
      toast.success("Product updated");
    },
    meta: { errorTitle: "Couldn't save product" },
  });
}
