import { ChangeStockReceivedDate } from "@/features/stock/server/stock-movements";
import {
  StockLedgerEntrySchema,
  ToStockLedgerEntryDTO,
} from "@/features/stock/validators/stock.schema";
import { ProductName } from "@/lib/activity/names";
import { CreateApiRoute } from "@/lib/api-handlers/rest.handler";
import { FormatDate } from "@/lib/format";
import { FormatPacking } from "@/lib/packing";
import {
  type ChangeReceivedDateInput,
  ChangeReceivedDateInputSchema,
} from "@/lib/received-date";

type Params = { productId: string; entryId: string };

// Corrects the day accepted stock came in. Whoever can accept stock can
// fix the date it was accepted for.
export const PATCH = CreateApiRoute<ChangeReceivedDateInput, Params>({
  moduleName: "stock.received-date",
  schema: ChangeReceivedDateInputSchema,
  requiresAuth: { status: true, permission: "stock:accept" },
  responseSchema: StockLedgerEntrySchema,
  activity: async ({ body, result, params }) => {
    const name = await ProductName(params?.productId);
    return {
      type: "stock",
      action: "stock.received-date",
      message: `Changed the received date of ${FormatPacking(result.quantityCartons, "CARTON")} of ${name} to ${FormatDate(result.receivedAt)}`,
      entityType: "product",
      entityId: params?.productId,
      entityLabel: name,
      changes: { entryId: params?.entryId, receivedDate: body.receivedDate },
    };
  },
  handler: async (body, _session, params) => {
    const { entry } = await ChangeStockReceivedDate({
      productId: params?.productId ?? "",
      entryId: params?.entryId ?? "",
      receivedDate: body.receivedDate,
    });
    return ToStockLedgerEntryDTO(entry);
  },
});
