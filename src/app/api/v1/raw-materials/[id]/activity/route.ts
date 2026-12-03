import { FormatMaterialQuantity } from "@/features/raw-materials/material-units";
import { RecordMaterialReceipt } from "@/features/raw-materials/server/material-movements";
import type { RecordMaterialActivityInput } from "@/features/raw-materials/validators/raw-material.schema";
import {
  RawMaterialLedgerEntrySchema,
  RecordMaterialActivityInputSchema,
  ToRawMaterialLedgerEntryDTO,
} from "@/features/raw-materials/validators/raw-material.schema";
import { ResolveReceivedAt } from "@/features/system/server/period-lock";
import { MaterialNameAndKind } from "@/lib/activity/names";
import { CreateApiRoute } from "@/lib/api-handlers/rest.handler";
import { ReceivedSuffix } from "@/lib/received-date";

type Params = { id: string };

export const POST = CreateApiRoute<RecordMaterialActivityInput, Params>({
  moduleName: "raw-materials.activity",
  schema: RecordMaterialActivityInputSchema,
  requiresAuth: {
    status: true,
    permission: ["raw-material:record", "raw-material:manage"],
  },
  responseSchema: RawMaterialLedgerEntrySchema,
  activity: async ({ body, result, params }) => {
    const { name, kind } = await MaterialNameAndKind(params?.id);
    return {
      type: "materials",
      action: "material.receive",
      message: `Received ${FormatMaterialQuantity(body.quantityKg, kind)} of ${name}${ReceivedSuffix(result.receivedAt, result.createdAt)}`,
      entityType: "material",
      entityId: params?.id,
      entityLabel: name,
      changes: {
        quantityKg: body.quantityKg,
        balanceAfterKg: result.balanceAfterKg,
        note: body.note,
        receivedDate: body.receivedDate,
      },
    };
  },
  handler: async (body, session, params) => {
    const receivedAt = await ResolveReceivedAt(body.receivedDate);
    const entry = await RecordMaterialReceipt({
      materialId: params?.id ?? "",
      quantityKg: body.quantityKg,
      note: body.note,
      receivedAt,
      createdById: session?.id ?? "",
    });
    return ToRawMaterialLedgerEntryDTO(entry);
  },
});
