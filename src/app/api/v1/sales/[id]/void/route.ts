import { MoneyAccessFor } from "@/features/products/price-access";
import { SaleTotalForLog } from "@/features/sales/server/sale-total";
import { VoidSale } from "@/features/sales/server/void-sale";
import {
  type SaleDTO,
  SaleSchema,
  ToSaleDTO,
  type VoidSaleInput,
  VoidSaleInputSchema,
} from "@/features/sales/validators/sale.schema";
import { CreateApiRoute } from "@/lib/api-handlers/rest.handler";
import { LoadUserNames } from "@/lib/server/user-names";

type Params = { id: string };

export const POST = CreateApiRoute<VoidSaleInput, Params, SaleDTO>({
  moduleName: "sales.void",
  schema: VoidSaleInputSchema,
  requiresAuth: { status: true, permission: "sale:void" },
  responseSchema: SaleSchema,
  activity: async ({ body, result }) => {
    const totalAmount = await SaleTotalForLog(result);
    return {
      type: "sales",
      action: "sale.void",
      message: `Voided sale ${result.referenceCode} (ETB ${totalAmount})`,
      severity: "WARN",
      entityType: "sale",
      entityId: result.id,
      entityLabel: result.referenceCode,
      changes: { reason: body.reason, totalAmount },
    };
  },
  handler: async (body, session, params) => {
    const sale = await VoidSale(
      params?.id ?? "",
      body.reason,
      session?.id ?? "",
    );
    return ToSaleDTO(
      sale,
      await LoadUserNames([sale.createdById, sale.voidedById]),
      MoneyAccessFor(session?.permissions),
    );
  },
});
