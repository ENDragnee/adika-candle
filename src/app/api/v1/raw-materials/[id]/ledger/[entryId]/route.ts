import { FormatMaterialQuantity } from "@/features/raw-materials/material-units";
import { ChangeMaterialReceivedDate } from "@/features/raw-materials/server/material-movements";
import {
  RawMaterialLedgerEntrySchema,
  ToRawMaterialLedgerEntryDTO,
} from "@/features/raw-materials/validators/raw-material.schema";
import { MaterialNameAndKind } from "@/lib/activity/names";
import { CreateApiRoute } from "@/lib/api-handlers/rest.handler";
import { FormatDate } from "@/lib/format";
import {
  type ChangeReceivedDateInput,
  ChangeReceivedDateInputSchema,
} from "@/lib/received-date";

type Params = { id: string; entryId: string };

// Corrects the day a delivery arrived. Whoever can record deliveries can
// fix the date they were recorded for.
export const PATCH = CreateApiRoute<ChangeReceivedDateInput, Params>({
  moduleName: "raw-materials.received-date",
  schema: ChangeReceivedDateInputSchema,
  requiresAuth: {
    status: true,
    permission: ["raw-material:record", "raw-material:manage"],
  },
  responseSchema: RawMaterialLedgerEntrySchema,
  activity: async ({ body, result, params }) => {
    const { name, kind } = await MaterialNameAndKind(params?.id);
    return {
      type: "materials",
      action: "material.received-date",
      message: `Changed the received date of ${FormatMaterialQuantity(result.quantityKg, kind)} of ${name} to ${FormatDate(result.receivedAt)}`,
      entityType: "material",
      entityId: params?.id,
      entityLabel: name,
      changes: { entryId: params?.entryId, receivedDate: body.receivedDate },
    };
  },
  handler: async (body, _session, params) => {
    const { entry } = await ChangeMaterialReceivedDate({
      materialId: params?.id ?? "",
      entryId: params?.entryId ?? "",
      receivedDate: body.receivedDate,
    });
    return ToRawMaterialLedgerEntryDTO(entry);
  },
});
