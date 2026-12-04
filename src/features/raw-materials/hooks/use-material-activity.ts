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
import type { CorrectQuantityInput } from "@/lib/schemas/quantity-correction.schema";
import type { StockCountInput } from "@/lib/schemas/stock-count.schema";
import {
  ChangeMaterialReceivedDate,
  CorrectMaterialReceipt,
  FetchMaterialLedger,
  FetchMaterialReceipts,
  RecordMaterialActivity,
  RecordMaterialCount,
} from "../services/raw-material.service";
import type { RecordMaterialActivityInput } from "../validators/raw-material.schema";

export function useMaterialLedger(
  materialId: string,
  params: PaginationParams = {},
) {
  return useQuery({
    queryKey: qk.materials.ledger(materialId, params),
    queryFn: () => FetchMaterialLedger(materialId, params),
    placeholderData: keepPreviousData,
    enabled: Boolean(materialId),
  });
}

export function useRecordMaterialActivity() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: ({
      materialId,
      input,
    }: {
      materialId: string;
      input: RecordMaterialActivityInput;
    }) => RecordMaterialActivity(materialId, input),
    onSuccess: () => {
      Invalidate(queryClient, "material");
      toast.success("Material activity recorded");
    },
    meta: { errorTitle: "Couldn't record activity" },
  });
}

export function useRecordMaterialCount(materialId: string) {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (input: StockCountInput) =>
      RecordMaterialCount(materialId, input),
    onSuccess: () => {
      Invalidate(queryClient, "material");
      toast.success("Stock count recorded");
    },
    meta: { errorTitle: "Couldn't record the stock count" },
  });
}

// Recent deliveries, newest first (the Inventory Manager's list).
export function useMaterialReceipts(params: PaginationParams = {}) {
  return useQuery({
    queryKey: qk.materials.receipts(params),
    queryFn: () => FetchMaterialReceipts(params),
    placeholderData: keepPreviousData,
  });
}

export function useChangeMaterialReceivedDate() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: ({
      materialId,
      entryId,
      receivedDate,
    }: {
      materialId: string;
      entryId: string;
      receivedDate: string;
    }) => ChangeMaterialReceivedDate(materialId, entryId, { receivedDate }),
    onSuccess: () => {
      Invalidate(queryClient, "material");
      toast.success("Received date changed");
    },
    meta: { errorTitle: "Couldn't change the received date" },
  });
}

// Fixes a mistyped delivery in place.
export function useCorrectMaterialReceipt() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: ({
      materialId,
      entryId,
      input,
    }: {
      materialId: string;
      entryId: string;
      input: CorrectQuantityInput;
    }) => CorrectMaterialReceipt(materialId, entryId, input),
    onSuccess: () => {
      Invalidate(queryClient, "material");
      toast.success("Quantity corrected");
    },
    meta: { errorTitle: "Couldn't correct the quantity" },
  });
}
