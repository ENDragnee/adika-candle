import { z } from "zod";
import { FormatMaterialQuantity } from "@/features/raw-materials/material-units";
import { CorrectMaterialReceipt } from "@/features/raw-materials/server/material-movements";
import {
  RawMaterialLedgerEntrySchema,
  ToRawMaterialLedgerEntryDTO,
} from "@/features/raw-materials/validators/raw-material.schema";
import { MaterialNameAndKind } from "@/lib/activity/names";
import { CreateApiRoute } from "@/lib/api-handlers/rest.handler";
import {
  type CorrectQuantityInput,
  CorrectQuantityInputSchema,
} from "@/lib/schemas/quantity-correction.schema";

type Params = { id: string; entryId: string };

// The corrected entry, plus what it said just before this correction.
const ResultSchema = RawMaterialLedgerEntrySchema.extend({
  previousQuantity: z.string(),
});
type Result = z.infer<typeof ResultSchema>;

// Corrects a mistyped delivery in place. Same permission as a material
// stock count: it changes the recorded balance.
export const PATCH = CreateApiRoute<CorrectQuantityInput, Params, Result>({
  moduleName: "raw-materials.correct-quantity",
  schema: CorrectQuantityInputSchema,
  requiresAuth: { status: true, permission: "stock:adjust" },
  responseSchema: ResultSchema,
  activity: async ({ body, result, params }) => {
    const { name, kind } = await MaterialNameAndKind(params?.id);
    return {
      type: "materials",
      action: "material.correct-quantity",
      message: `Corrected a delivery of ${name} from ${FormatMaterialQuantity(result.previousQuantity, kind)} to ${FormatMaterialQuantity(result.quantityKg, kind)}: ${body.reason}`,
      severity: "WARN",
      entityType: "material",
      entityId: params?.id,
      entityLabel: name,
      changes: {
        entryId: params?.entryId,
        from: result.previousQuantity,
        to: result.quantityKg,
        reason: body.reason,
      },
    };
  },
  handler: async (body, session, params) => {
    const { previousQuantity, entry } = await CorrectMaterialReceipt({
      materialId: params?.id ?? "",
      entryId: params?.entryId ?? "",
      quantity: body.quantity,
      reason: body.reason,
      correctedById: session?.id ?? "",
    });
    return {
      ...ToRawMaterialLedgerEntryDTO(entry),
      previousQuantity: previousQuantity.toString(),
    };
  },
});
