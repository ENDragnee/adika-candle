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
  CreateCategory,
  DeactivateCategory,
  FetchCategories,
  UpdateCategory,
} from "../services/category.service";
import type {
  CreateCategoryInput,
  UpdateCategoryInput,
} from "../validators/category.schema";

export function useCategories(params: PaginationParams = {}) {
  return useQuery({
    queryKey: qk.categories.list(params),
    queryFn: () => FetchCategories(params),
    placeholderData: keepPreviousData,
  });
}

export function useCreateCategory() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (input: CreateCategoryInput) => CreateCategory(input),
    onSuccess: () => {
      Invalidate(queryClient, "category");
      toast.success("Category added");
    },
    meta: { errorTitle: "Couldn't add category" },
  });
}

export function useUpdateCategory() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: ({ id, input }: { id: string; input: UpdateCategoryInput }) =>
      UpdateCategory(id, input),
    onSuccess: () => {
      Invalidate(queryClient, "category");
      toast.success("Category updated");
    },
    meta: { errorTitle: "Couldn't save category" },
  });
}

export function useDeactivateCategory() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (id: string) => DeactivateCategory(id),
    onSuccess: () => {
      Invalidate(queryClient, "category");
      toast.success("Category deactivated");
    },
    meta: { errorTitle: "Couldn't deactivate category" },
  });
}
