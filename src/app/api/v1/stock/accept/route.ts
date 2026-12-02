import { AcceptStock } from "@/features/stock/server/stock-movements";
import {
  AcceptStockInputSchema,
  StockLedgerEntrySchema,
  ToStockLedgerEntryDTO,
} from "@/features/stock/validators/stock.schema";
import { ResolveReceivedAt } from "@/features/system/server/period-lock";
import { ProductName } from "@/lib/activity/names";
import { CreateApiRoute } from "@/lib/api-handlers/rest.handler";
import { ReceivedSuffix } from "@/lib/received-date";

export const POST = CreateApiRoute({
  moduleName: "stock.accept",
  schema: AcceptStockInputSchema,
  requiresAuth: { status: true, permission: "stock:accept" },
  responseSchema: StockLedgerEntrySchema,
  activity: async ({ body, result }) => {
    const name = await ProductName(body.productId);
    return {
      type: "stock",
      action: "stock.accept",
      message: `Accepted ${body.cartons} crt of ${name} (${result.quantityKg} kg of wax used)${ReceivedSuffix(result.receivedAt, result.createdAt)}`,
      entityType: "product",
      entityId: body.productId,
      entityLabel: name,
      changes: {
        cartons: body.cartons,
        waxKg: result.quantityKg,
        note: body.note,
        receivedDate: body.receivedDate,
      },
    };
  },
  handler: async (body, session) => {
    const receivedAt = await ResolveReceivedAt(body.receivedDate);
    const entry = await AcceptStock({
      productId: body.productId,
      cartons: body.cartons,
      note: body.note,
      receivedAt,
      createdById: session?.id ?? "",
    });
    return ToStockLedgerEntryDTO(entry);
  },
});
