import { axiosInstance } from "@/lib/axios";
import type { Paginated, PaginationParams } from "@/lib/pagination";
import type { ChangeReceivedDateInput } from "@/lib/received-date";
import type { CorrectQuantityInput } from "@/lib/schemas/quantity-correction.schema";
import type { ProductStockCountInput } from "@/lib/schemas/stock-count.schema";
import type {
  AcceptStockInput,
  StockBalanceDTO,
  StockBalanceQuery,
  StockLedgerEntryDTO,
  StockReceiptDTO,
  StockSummaryDTO,
} from "../validators/stock.schema";

export type StockBalancesQueryParams = StockBalanceQuery & PaginationParams;

export async function FetchStockBalances(
  params: StockBalancesQueryParams = {},
): Promise<Paginated<StockBalanceDTO>> {
  const { data } = await axiosInstance.get<Paginated<StockBalanceDTO>>(
    "/api/v1/stock",
    { params },
  );
  return data;
}

export async function FetchProductLedger(
  productId: string,
  params: PaginationParams = {},
): Promise<Paginated<StockLedgerEntryDTO>> {
  const { data } = await axiosInstance.get<Paginated<StockLedgerEntryDTO>>(
    `/api/v1/stock/${productId}/ledger`,
    { params },
  );
  return data;
}

export async function AcceptStock(
  input: AcceptStockInput,
): Promise<StockLedgerEntryDTO> {
  const { data } = await axiosInstance.post<StockLedgerEntryDTO>(
    "/api/v1/stock/accept",
    input,
  );
  return data;
}

export async function RecordStockCount(
  productId: string,
  input: ProductStockCountInput,
): Promise<StockLedgerEntryDTO> {
  const { data } = await axiosInstance.post<StockLedgerEntryDTO>(
    `/api/v1/stock/${productId}/count`,
    input,
  );
  return data;
}

export async function FetchStockSummary(): Promise<StockSummaryDTO> {
  const { data } = await axiosInstance.get<StockSummaryDTO>(
    "/api/v1/stock/summary",
  );
  return data;
}

export async function FetchStockReceipts(
  params: PaginationParams = {},
): Promise<Paginated<StockReceiptDTO>> {
  const { data } = await axiosInstance.get<Paginated<StockReceiptDTO>>(
    "/api/v1/stock/receipts",
    { params },
  );
  return data;
}

export async function ChangeStockReceivedDate(
  productId: string,
  entryId: string,
  input: ChangeReceivedDateInput,
): Promise<StockLedgerEntryDTO> {
  const { data } = await axiosInstance.patch<StockLedgerEntryDTO>(
    `/api/v1/stock/${productId}/ledger/${entryId}`,
    input,
  );
  return data;
}

// The corrected entry, what it said before, and whether the wax it used
// was corrected too (false for an accept with no linked wax entry).
export type CorrectedStockEntryDTO = StockLedgerEntryDTO & {
  previousCartons: string;
  waxCorrected: boolean;
};

// Fixes mistyped accepted stock (Manager, stock:adjust).
export async function CorrectStockQuantity(
  productId: string,
  entryId: string,
  input: CorrectQuantityInput,
): Promise<CorrectedStockEntryDTO> {
  const { data } = await axiosInstance.patch<CorrectedStockEntryDTO>(
    `/api/v1/stock/${productId}/ledger/${entryId}/quantity`,
    input,
  );
  return data;
}
