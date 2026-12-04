import { axiosInstance } from "@/lib/axios";
import type { Paginated, PaginationParams } from "@/lib/pagination";
import type { ChangeReceivedDateInput } from "@/lib/received-date";
import type { CorrectQuantityInput } from "@/lib/schemas/quantity-correction.schema";
import type { StockCountInput } from "@/lib/schemas/stock-count.schema";
import type { RawMaterialKind } from "../material-units";
import type {
  CreateRawMaterialInput,
  MaterialReceiptDTO,
  RawMaterialBalanceDTO,
  RawMaterialBalanceQuery,
  RawMaterialDTO,
  RawMaterialLedgerEntryDTO,
  RecordMaterialActivityInput,
  UpdateRawMaterialInput,
} from "../validators/raw-material.schema";

export type RawMaterialsQueryParams = PaginationParams & {
  kind?: RawMaterialKind;
};

export type RawMaterialBalancesQueryParams = RawMaterialBalanceQuery &
  PaginationParams;

export async function FetchRawMaterials(
  params: RawMaterialsQueryParams = {},
): Promise<Paginated<RawMaterialDTO>> {
  const { data } = await axiosInstance.get<Paginated<RawMaterialDTO>>(
    "/api/v1/raw-materials",
    { params },
  );
  return data;
}

export async function FetchRawMaterial(id: string): Promise<RawMaterialDTO> {
  const { data } = await axiosInstance.get<RawMaterialDTO>(
    `/api/v1/raw-materials/${id}`,
  );
  return data;
}

export async function CreateRawMaterial(
  input: CreateRawMaterialInput,
): Promise<RawMaterialDTO> {
  const { data } = await axiosInstance.post<RawMaterialDTO>(
    "/api/v1/raw-materials",
    input,
  );
  return data;
}

export async function UpdateRawMaterial(
  id: string,
  input: UpdateRawMaterialInput,
): Promise<RawMaterialDTO> {
  const { data } = await axiosInstance.patch<RawMaterialDTO>(
    `/api/v1/raw-materials/${id}`,
    input,
  );
  return data;
}

export async function FetchRawMaterialBalances(
  params: RawMaterialBalancesQueryParams = {},
): Promise<Paginated<RawMaterialBalanceDTO>> {
  const { data } = await axiosInstance.get<Paginated<RawMaterialBalanceDTO>>(
    "/api/v1/raw-materials/balances",
    { params },
  );
  return data;
}

export async function FetchMaterialLedger(
  materialId: string,
  params: PaginationParams = {},
): Promise<Paginated<RawMaterialLedgerEntryDTO>> {
  const { data } = await axiosInstance.get<
    Paginated<RawMaterialLedgerEntryDTO>
  >(`/api/v1/raw-materials/${materialId}/ledger`, { params });
  return data;
}

export async function RecordMaterialActivity(
  materialId: string,
  input: RecordMaterialActivityInput,
): Promise<RawMaterialLedgerEntryDTO> {
  const { data } = await axiosInstance.post<RawMaterialLedgerEntryDTO>(
    `/api/v1/raw-materials/${materialId}/activity`,
    input,
  );
  return data;
}

export async function RecordMaterialCount(
  materialId: string,
  input: StockCountInput,
): Promise<RawMaterialLedgerEntryDTO> {
  const { data } = await axiosInstance.post<RawMaterialLedgerEntryDTO>(
    `/api/v1/raw-materials/${materialId}/count`,
    input,
  );
  return data;
}

export async function FetchMaterialReceipts(
  params: PaginationParams = {},
): Promise<Paginated<MaterialReceiptDTO>> {
  const { data } = await axiosInstance.get<Paginated<MaterialReceiptDTO>>(
    "/api/v1/raw-materials/receipts",
    { params },
  );
  return data;
}

export async function ChangeMaterialReceivedDate(
  materialId: string,
  entryId: string,
  input: ChangeReceivedDateInput,
): Promise<RawMaterialLedgerEntryDTO> {
  const { data } = await axiosInstance.patch<RawMaterialLedgerEntryDTO>(
    `/api/v1/raw-materials/${materialId}/ledger/${entryId}`,
    input,
  );
  return data;
}

// Fixes a mistyped delivery (Manager, stock:adjust).
export async function CorrectMaterialReceipt(
  materialId: string,
  entryId: string,
  input: CorrectQuantityInput,
): Promise<RawMaterialLedgerEntryDTO> {
  const { data } = await axiosInstance.patch<RawMaterialLedgerEntryDTO>(
    `/api/v1/raw-materials/${materialId}/ledger/${entryId}/quantity`,
    input,
  );
  return data;
}
