import { MoneyAccessFor } from "@/features/products/price-access";
import { ChangeSaleSoldDate } from "@/features/sales/server/change-sold-date";
import {
  type SaleDTO,
  SaleSchema,
  ToSaleDTO,
} from "@/features/sales/validators/sale.schema";
import { CreateApiRoute } from "@/lib/api-handlers/rest.handler";
import { FormatDate } from "@/lib/format";
import { LoadUserNames } from "@/lib/server/user-names";
import {
  type ChangeSoldDateInput,
  ChangeSoldDateInputSchema,
} from "@/lib/sold-date";

type Params = { id: string };

// Corrects the day a sale was made. Whoever can record a sale can fix the
// date it was recorded for.
export const PATCH = CreateApiRoute<ChangeSoldDateInput, Params, SaleDTO>({
  moduleName: "sales.sold-date",
  schema: ChangeSoldDateInputSchema,
  requiresAuth: { status: true, permission: "sale:create" },
  responseSchema: SaleSchema,
  activity: ({ body, result }) => ({
    type: "sales",
    action: "sale.sold-date",
    message: `Changed the sold date of sale ${result.referenceCode} to ${FormatDate(result.soldAt ?? result.createdAt)}`,
    entityType: "sale",
    entityId: result.id,
    entityLabel: result.referenceCode,
    changes: { soldDate: body.soldDate },
  }),
  handler: async (body, session, params) => {
    const { sale } = await ChangeSaleSoldDate({
      saleId: params?.id ?? "",
      soldDate: body.soldDate,
    });
    return ToSaleDTO(
      sale,
      await LoadUserNames([sale.createdById, sale.voidedById]),
      MoneyAccessFor(session?.permissions),
    );
  },
});
