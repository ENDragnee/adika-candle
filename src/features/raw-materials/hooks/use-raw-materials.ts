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
  CreateRawMaterial,
  FetchRawMaterial,
  FetchRawMaterialBalances,
  FetchRawMaterials,
  type RawMaterialBalancesQueryParams,
  type RawMaterialsQueryParams,
  UpdateRawMaterial,
} from "../services/raw-material.service";
import type {
  CreateRawMaterialInput,
  RawMaterialBalanceDTO,
  UpdateRawMaterialInput,
} from "../validators/raw-material.schema";

export function useRawMaterials(params: RawMaterialsQueryParams = {}) {
  return useQuery({
    queryKey: qk.materials.list(params),
    queryFn: () => FetchRawMaterials(params),
    placeholderData: keepPreviousData,
  });
}

export function useRawMaterial(id: string) {
  return useQuery({
    queryKey: qk.materials.detail(id),
    queryFn: () => FetchRawMaterial(id),
    enabled: Boolean(id),
  });
}

// Lists keep their rows while the next page or search loads. A query for
// one material doesn't: another material's balance must never stand in
// for it.
export function useRawMaterialBalances(
  params: RawMaterialBalancesQueryParams = {},
  { enabled = true }: { enabled?: boolean } = {},
) {
  return useQuery({
    queryKey: qk.materials.balances(params),
    queryFn: () => FetchRawMaterialBalances(params),
    enabled,
    placeholderData: params.materialId ? undefined : keepPreviousData,
  });
}

function SelectFirst(
  page: Paginated<RawMaterialBalanceDTO>,
): RawMaterialBalanceDTO | null {
  return page.data[0] ?? null;
}

// One material's balance row (the material detail page).
export function useRawMaterialBalance(materialId: string) {
  return useQuery({
    queryKey: qk.materials.balances({ materialId }),
    queryFn: () => FetchRawMaterialBalances({ materialId }),
    enabled: Boolean(materialId),
    select: SelectFirst,
  });
}

export function useCreateRawMaterial() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (input: CreateRawMaterialInput) => CreateRawMaterial(input),
    onSuccess: () => {
      Invalidate(queryClient, "material");
      toast.success("Material added");
    },
    meta: { errorTitle: "Couldn't add material" },
  });
}

export function useUpdateRawMaterial() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: ({
      id,
      input,
    }: {
      id: string;
      input: UpdateRawMaterialInput;
    }) => UpdateRawMaterial(id, input),
    onSuccess: () => {
      // Alert levels feed the bell, Stock Health and the Dashboard.
      Invalidate(queryClient, "material");
      toast.success("Material updated");
    },
    meta: { errorTitle: "Couldn't save material" },
  });
}

export function useDeactivateRawMaterial() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (id: string) => UpdateRawMaterial(id, { isActive: false }),
    onSuccess: () => {
      Invalidate(queryClient, "material");
      toast.success("Material deactivated");
    },
    meta: { errorTitle: "Couldn't deactivate material" },
  });
}
