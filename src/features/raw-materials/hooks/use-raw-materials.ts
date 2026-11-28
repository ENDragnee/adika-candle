"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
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
  UpdateRawMaterialInput,
} from "../validators/raw-material.schema";

export const RAW_MATERIALS_QUERY_KEY = ["raw-materials"] as const;
export const rawMaterialsQueryKey = (params: RawMaterialsQueryParams) =>
  ["raw-materials", params] as const;
export const rawMaterialQueryKey = (id: string) =>
  ["raw-materials", id] as const;
export const RAW_MATERIAL_BALANCES_QUERY_KEY = [
  "raw-materials",
  "balances",
] as const;
export const rawMaterialBalancesQueryKey = (
  params: RawMaterialBalancesQueryParams,
) => ["raw-materials", "balances", params] as const;

export function useRawMaterials(params: RawMaterialsQueryParams = {}) {
  return useQuery({
    queryKey: rawMaterialsQueryKey(params),
    queryFn: () => FetchRawMaterials(params),
  });
}

export function useRawMaterial(id: string) {
  return useQuery({
    queryKey: rawMaterialQueryKey(id),
    queryFn: () => FetchRawMaterial(id),
    enabled: Boolean(id),
  });
}

export function useRawMaterialBalances(
  params: RawMaterialBalancesQueryParams = {},
  { enabled = true }: { enabled?: boolean } = {},
) {
  return useQuery({
    queryKey: rawMaterialBalancesQueryKey(params),
    queryFn: () => FetchRawMaterialBalances(params),
    enabled,
  });
}

export function useCreateRawMaterial() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (input: CreateRawMaterialInput) => CreateRawMaterial(input),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: RAW_MATERIALS_QUERY_KEY });
      queryClient.invalidateQueries({
        queryKey: RAW_MATERIAL_BALANCES_QUERY_KEY,
      });
      // Alert levels feed the bell (["stock", "alerts"]) and Stock Health.
      queryClient.invalidateQueries({ queryKey: ["stock"] });
      queryClient.invalidateQueries({ queryKey: ["analytics"] });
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
      queryClient.invalidateQueries({ queryKey: RAW_MATERIALS_QUERY_KEY });
      queryClient.invalidateQueries({
        queryKey: RAW_MATERIAL_BALANCES_QUERY_KEY,
      });
      // Alert levels feed the bell (["stock", "alerts"]) and Stock Health.
      queryClient.invalidateQueries({ queryKey: ["stock"] });
      queryClient.invalidateQueries({ queryKey: ["analytics"] });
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
      queryClient.invalidateQueries({ queryKey: RAW_MATERIALS_QUERY_KEY });
      queryClient.invalidateQueries({
        queryKey: RAW_MATERIAL_BALANCES_QUERY_KEY,
      });
      // Alert levels feed the bell (["stock", "alerts"]) and Stock Health.
      queryClient.invalidateQueries({ queryKey: ["stock"] });
      queryClient.invalidateQueries({ queryKey: ["analytics"] });
      toast.success("Material deactivated");
    },
    meta: { errorTitle: "Couldn't deactivate material" },
  });
}
