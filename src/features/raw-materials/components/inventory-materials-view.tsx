"use client";

import { Section } from "@/components/ui/section";
import { MaterialBalanceList } from "./material-balance-list";
import { MaterialReceiptList } from "./material-receipt-list";
import { RecordActivityDialog } from "./record-activity-dialog";

export function InventoryMaterialsView({
  canChangeDate,
}: {
  canChangeDate: boolean;
}) {
  return (
    <div className="flex flex-col gap-8">
      <div className="flex flex-col gap-4">
        <div className="flex justify-end">
          <RecordActivityDialog />
        </div>
        <MaterialBalanceList />
      </div>
      <Section
        title="Recent deliveries"
        description="The day each delivery arrived. Fix it here if it was entered for the wrong day."
      >
        <MaterialReceiptList canChangeDate={canChangeDate} />
      </Section>
    </div>
  );
}
