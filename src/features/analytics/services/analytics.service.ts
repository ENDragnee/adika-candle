import { axiosInstance } from "@/lib/axios";
import {
  type BestSellersDTO,
  BestSellersSchema,
  type ManagerDashboardDTO,
  ManagerDashboardSchema,
  type ProductionReportDTO,
  ProductionReportSchema,
  type ProfitabilityDTO,
  ProfitabilitySchema,
  type ReportGranularity,
  type StockHealthDTO,
  StockHealthSchema,
} from "../validators/analytics.schema";

// No graphql-request/Apollo dependency in this app (see docs/DECISIONS.md) —
// a plain POST to the Yoga endpoint is enough for the one query this
// feature needs.
const MANAGER_DASHBOARD_QUERY = /* GraphQL */ `
  query ManagerDashboard {
    dashboard {
      today {
        salesAmount
        cashAmount
        onAccountAmount
        saleCount
        yesterdaySalesAmount
      }
      salesTrend {
        date
        totalAmount
        cashAmount
        onAccountAmount
        saleCount
      }
      salesTotalLast30Days
      salesTotalPrior30Days
      receivables {
        owedToUs
        customerCredit
        debtorCount
        creditCount
      }
      topDebtors {
        accountId
        customerId
        customerName
        balance
        lastPaymentAt
      }
      stockDistribution {
        status
        count
      }
      attention {
        id
        kind
        severity
        subjectName
        href
        materialKind
        materialQuantity
        materialThreshold
        quantityCartons
        thresholdCartons
        daysOfCover
        amount
        lastPaymentAt
      }
    }
  }
`;

interface GraphqlResponse<T> {
  data?: T;
  errors?: { message: string }[];
}

export async function FetchManagerDashboard(): Promise<ManagerDashboardDTO> {
  const { data } = await axiosInstance.post<
    GraphqlResponse<{ dashboard: unknown }>
  >("/api/graphql", { query: MANAGER_DASHBOARD_QUERY });

  if (data.errors?.length) {
    throw new Error(data.errors[0]?.message ?? "Failed to load dashboard");
  }

  return ManagerDashboardSchema.parse(data.data?.dashboard);
}

async function RunGraphqlQuery<T>(
  query: string,
  variables: Record<string, unknown>,
) {
  const { data } = await axiosInstance.post<GraphqlResponse<T>>(
    "/api/graphql",
    {
      query,
      variables,
    },
  );

  if (data.errors?.length) {
    throw new Error(data.errors[0]?.message ?? "Analytics query failed");
  }

  return data.data as T;
}

const PRODUCTION_REPORT_QUERY = /* GraphQL */ `
  query ProductionReport(
    $granularity: ReportGranularity!
    $offset: Int
    $from: String
    $to: String
  ) {
    productionReport(
      granularity: $granularity
      offset: $offset
      from: $from
      to: $to
    ) {
      granularity
      periodLabel
      periodStart
      periodEnd
      offset
      hasNext
      waxCheck {
        status
        expectedKg
        actualKg
        countCorrectionKg
        gapKg
        gapCartons
        hasCount
      }
      materials {
        materialId
        materialName
        kind
        openingKg
        receivedKg
        consumedKg
        adjustedKg
        closingKg
        avgDailyUse
        daysLeft
        neededForStock
      }
      packaging {
        materialId
        materialName
        kind
        openingKg
        receivedKg
        consumedKg
        adjustedKg
        closingKg
        avgDailyUse
        daysLeft
        neededForStock
      }
      products {
        productId
        productName
        productSku
        cartonSize
        packetMaterialId
        cartonMaterialId
        openingCartons
        producedCartons
        soldCartons
        adjustedCartons
        closingCartons
        waxKg
      }
      trend {
        periodKey
        periodLabel
        producedCartons
        waxExpectedKg
        waxActualKg
        waxUsedKg
        cartonsUsed
        packetsUsed
        packetsByMaterial {
          materialId
          name
          quantity
        }
      }
      windowDays
      previous {
        periodLabel
        waxUsedKg
        cartonsUsed
        packetsUsed
      }
      daily {
        dateKey
        label
        cartonsUsed
        packetsUsed
      }
    }
  }
`;

export interface DateRangeArgs {
  from?: string;
  to?: string;
}

export async function FetchProductionReport(
  granularity: ReportGranularity,
  offset = 0,
  range: DateRangeArgs = {},
): Promise<ProductionReportDTO> {
  const result = await RunGraphqlQuery<{ productionReport: unknown }>(
    PRODUCTION_REPORT_QUERY,
    { granularity, offset, ...range },
  );
  return ProductionReportSchema.parse(result.productionReport);
}

const PROFITABILITY_QUERY = /* GraphQL */ `
  query Profitability($from: String, $to: String) {
    profitability(from: $from, to: $to) {
      periodDays
      stats {
        totalRevenue
        costedRevenue
        totalCost
        totalProfit
        averageMarginPercent
        includedSaleCount
        excludedSaleCount
      }
      trend {
        date
        label
        revenue
        profit
        marginPercent
      }
      products {
        productId
        productName
        productSku
        currentPricePerCarton
        currentCostPerCarton
        currentMarginPercent
        realizedMarginPercent
        unitsSoldCartons
        revenue
        totalProfit
        uncostedSaleCount
      }
    }
  }
`;

export async function FetchProfitability(
  range: DateRangeArgs,
): Promise<ProfitabilityDTO> {
  const result = await RunGraphqlQuery<{ profitability: unknown }>(
    PROFITABILITY_QUERY,
    { ...range },
  );
  return ProfitabilitySchema.parse(result.profitability);
}

const STOCK_HEALTH_QUERY = /* GraphQL */ `
  query StockHealth {
    stockHealth {
      windowDays
      distribution {
        status
        count
      }
      rows {
        productId
        productName
        productSku
        quantityCartons
        thresholdCartons
        status
        averageDailySalesCartons
        daysOfCover
      }
      materials {
        materialId
        materialName
        kind
        quantity
        threshold
        status
      }
    }
  }
`;

export async function FetchStockHealth(): Promise<StockHealthDTO> {
  const result = await RunGraphqlQuery<{ stockHealth: unknown }>(
    STOCK_HEALTH_QUERY,
    {},
  );
  return StockHealthSchema.parse(result.stockHealth);
}

const BEST_SELLERS_QUERY = /* GraphQL */ `
  query BestSellers($from: String, $to: String) {
    bestSellers(from: $from, to: $to) {
      periodDays
      byQuantity {
        productId
        productName
        productSku
        categoryName
        unitsSoldCartons
        revenue
        priorUnitsSoldCartons
        priorRevenue
      }
      byRevenue {
        productId
        productName
        productSku
        categoryName
        unitsSoldCartons
        revenue
        priorUnitsSoldCartons
        priorRevenue
      }
    }
  }
`;

export async function FetchBestSellers(
  range: DateRangeArgs,
): Promise<BestSellersDTO> {
  const result = await RunGraphqlQuery<{ bestSellers: unknown }>(
    BEST_SELLERS_QUERY,
    { ...range },
  );
  return BestSellersSchema.parse(result.bestSellers);
}
