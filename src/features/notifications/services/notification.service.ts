import { axiosInstance } from "@/lib/axios";
import type { StockAlertDTO } from "../validators/stock-alert.schema";

export async function FetchStockAlerts(): Promise<StockAlertDTO[]> {
  const { data } = await axiosInstance.get<StockAlertDTO[]>(
    "/api/v1/notifications/stock-alerts",
  );
  return data;
}
