"use client";

import {
  keepPreviousData,
  useMutation,
  useQuery,
  useQueryClient,
} from "@tanstack/react-query";
import { toast } from "sonner";
import type { Paginated, PaginationParams } from "@/lib/pagination";
import { Invalidate } from "@/lib/query-invalidation";
import { qk } from "@/lib/query-keys";
import type { CorrectQuantityInput } from "@/lib/schemas/quantity-correction.schema";
import type { ProductStockCountInput } from "@/lib/schemas/stock-count.schema";
import {
  AcceptStock,
  ChangeStockReceivedDate,
  CorrectStockQuantity,
  FetchProductLedger,
  FetchStockBalances,
  FetchStockReceipts,
  FetchStockSummary,
  RecordStockCount,
  type StockBalancesQueryParams,
} from "../services/stock.service";
import type {
  AcceptStockInput,
  StockBalanceDTO,
} from "../validators/stock.schema";

export function useStockBalances(params: StockBalancesQueryParams = {}) {
  return useQuery({
    queryKey: qk.stock.balances(params),
    queryFn: () => FetchStockBalances(params),
    // Lists keep their rows while the next page loads; a lookup for one
    // product never shows another product's stock in the meantime.
    placeholderData: params.productId ? undefined : keepPreviousData,
  });
}

function SelectFirst(page: Paginated<StockBalanceDTO>): StockBalanceDTO | null {
  return page.data[0] ?? null;
}

// One product's balance row (the Record Sale dialog). Off until a product
// is picked — before, an empty pick fetched every balance.
export function useStockBalance(productId: string) {
  return useQuery({
    queryKey: qk.stock.balances({ productId }),
    queryFn: () => FetchStockBalances({ productId }),
    enabled: Boolean(productId),
    select: SelectFirst,
  });
}

export function useStockSummary() {
  return useQuery({
    queryKey: qk.stock.summary,
    queryFn: FetchStockSummary,
  });
}

export function useProductLedger(
  productId: string,
  params: PaginationParams = {},
) {
  return useQuery({
    queryKey: qk.stock.ledger(productId, params),
    queryFn: () => FetchProductLedger(productId, params),
    placeholderData: keepPreviousData,
    enabled: Boolean(productId),
  });
}

export function useAcceptStock() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (input: AcceptStockInput) => AcceptStock(input),
    onSuccess: () => {
      Invalidate(queryClient, "production");
      toast.success("Stock accepted");
    },
    // AcceptStockForm shows INSUFFICIENT_WAX inline and toasts the rest.
    meta: { errorTitle: "Couldn't accept stock", silentError: true },
  });
}

export function useRecordStockCount(productId: string) {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (input: ProductStockCountInput) =>
      RecordStockCount(productId, input),
    onSuccess: () => {
      Invalidate(queryClient, "production");
      toast.success("Stock count recorded");
    },
    meta: { errorTitle: "Couldn't record the stock count" },
  });
}

// Recent stock accepted, newest first (the Inventory Manager's list).
export function useStockReceipts(params: PaginationParams = {}) {
  return useQuery({
    queryKey: qk.stock.receipts(params),
    queryFn: () => FetchStockReceipts(params),
    placeholderData: keepPreviousData,
  });
}

// Moves accepted stock (and the wax it used) to the day it came in.
export function useChangeStockReceivedDate() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: ({
      productId,
      entryId,
      receivedDate,
    }: {
      productId: string;
      entryId: string;
      receivedDate: string;
    }) => ChangeStockReceivedDate(productId, entryId, { receivedDate }),
    onSuccess: () => {
      Invalidate(queryClient, "production");
      toast.success("Received date changed");
    },
    meta: { errorTitle: "Couldn't change the received date" },
  });
}

// Fixes mistyped accepted stock in place; the wax it used follows.
export function useCorrectStockQuantity() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: ({
      productId,
      entryId,
      input,
    }: {
      productId: string;
      entryId: string;
      input: CorrectQuantityInput;
    }) => CorrectStockQuantity(productId, entryId, input),
    onSuccess: (result) => {
      Invalidate(queryClient, "production");
      // An accept from before wax entries were linked to it: only the
      // stock moved.
      if (!result.waxCorrected) {
        toast.warning(
          "Stock corrected. The wax it used wasn't linked, so record a wax count if needed",
        );
        return;
      }
      toast.success("Quantity corrected");
    },
    meta: { errorTitle: "Couldn't correct the quantity" },
  });
}
