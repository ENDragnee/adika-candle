import { z } from "zod";
import { CorrectStockQuantity } from "@/features/stock/server/stock-movements";
import {
  StockLedgerEntrySchema,
  ToStockLedgerEntryDTO,
} from "@/features/stock/validators/stock.schema";
import { ProductName } from "@/lib/activity/names";
import { CreateApiRoute } from "@/lib/api-handlers/rest.handler";
import { CartonsString } from "@/lib/carton-decimal";
import { FormatPacking } from "@/lib/packing";
import {
  type CorrectQuantityInput,
  CorrectQuantityInputSchema,
} from "@/lib/schemas/quantity-correction.schema";

type Params = { productId: string; entryId: string };

// The corrected entry, plus what it said just before this correction and
// whether the wax it used was corrected too (false when the accept has no
// linked wax entry: only the stock moved).
const ResultSchema = StockLedgerEntrySchema.extend({
  previousCartons: z.string(),
  waxCorrected: z.boolean(),
});
type Result = z.infer<typeof ResultSchema>;

// Corrects mistyped accepted stock (and the wax it used) in place. Same
// permission as a stock count: it changes the recorded balance.
export const PATCH = CreateApiRoute<CorrectQuantityInput, Params, Result>({
  moduleName: "stock.correct-quantity",
  schema: CorrectQuantityInputSchema,
  requiresAuth: { status: true, permission: "stock:adjust" },
  responseSchema: ResultSchema,
  activity: async ({ body, result, params }) => {
    const name = await ProductName(params?.productId);
    return {
      type: "stock",
      action: "stock.correct-quantity",
      message: `Corrected accepted stock of ${name} from ${FormatPacking(result.previousCartons, "CARTON")} to ${FormatPacking(result.quantityCartons, "CARTON")}: ${body.reason}${result.waxCorrected ? "" : ". The wax it used wasn't linked, so the wax was not corrected"}`,
      severity: "WARN",
      entityType: "product",
      entityId: params?.productId,
      entityLabel: name,
      changes: {
        entryId: params?.entryId,
        fromCartons: result.previousCartons,
        toCartons: result.quantityCartons,
        reason: body.reason,
        waxCorrected: result.waxCorrected,
      },
    };
  },
  handler: async (body, session, params) => {
    const { previousQuantityKg, entry, waxCorrected } =
      await CorrectStockQuantity({
        productId: params?.productId ?? "",
        entryId: params?.entryId ?? "",
        cartons: body.quantity,
        reason: body.reason,
        correctedById: session?.id ?? "",
      });
    return {
      ...ToStockLedgerEntryDTO(entry),
      previousCartons: CartonsString(
        previousQuantityKg,
        entry.product.cartonSize,
      ),
      waxCorrected,
    };
  },
});
