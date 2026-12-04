"use client";

import { TOUR_TARGETS } from "@/components/tour/tour-elements";
import { Section } from "@/components/ui/section";
import { AcceptStockDialog } from "./accept-stock-dialog";
import { StockBalanceList } from "./stock-balance-list";
import { StockReceiptList } from "./stock-receipt-list";

export function InventoryStockView({
  canChangeDate,
}: {
  canChangeDate: boolean;
}) {
  return (
    <div className="flex flex-col gap-8">
      <div className="flex flex-col gap-4">
        <div className="flex justify-end">
          <AcceptStockDialog />
        </div>
        <StockBalanceList />
      </div>
      <Section
        title="Recently accepted"
        tourId={TOUR_TARGETS.stockReceipts}
        description="The day each batch came in. Fix it here if it was entered for the wrong day."
      >
        <StockReceiptList canChangeDate={canChangeDate} />
      </Section>
    </div>
  );
}
