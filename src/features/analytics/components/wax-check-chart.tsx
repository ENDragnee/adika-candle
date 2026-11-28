"use client";

import { Section } from "@/components/ui/section";
import { FormatKg, FormatNumber } from "@/lib/format";
import type { ProductionReportDTO } from "../validators/analytics.schema";
import { TrendLineChart } from "./trend-line-chart";

// The Wax check view: the trend chart that used to sit in the Production
// tab, moved here unchanged.
export function WaxCheckChart({ data }: { data: ProductionReportDTO }) {
  return (
    <Section
      title="Wax used vs. what production needed"
      description="Kilograms per period, ending with the selected one. Where the used line sits above, wax went into something other than recorded cartons."
    >
      <TrendLineChart
        points={data.trend.map((point) => ({
          key: point.periodKey,
          label: point.periodLabel,
          values: {
            actual: Number(point.waxActualKg),
            expected: Number(point.waxExpectedKg),
          },
        }))}
        series={[
          {
            key: "actual",
            label: "Wax used",
            color: "var(--color-chart-series-1)",
          },
          {
            key: "expected",
            label: "Needed for cartons produced",
            color: "var(--color-chart-series-2)",
          },
        ]}
        valueFormatter={FormatKg}
        axisFormatter={(value) => FormatNumber(value, 0)}
      />
    </Section>
  );
}
