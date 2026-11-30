import { GraphQLError } from "graphql";
import { createSchema, createYoga } from "graphql-yoga";
import type { NextRequest } from "next/server";
import { z } from "zod";
import {
  BuildBestSellers,
  DEFAULT_BEST_SELLERS_WINDOW_DAYS,
} from "@/features/analytics/server/best-sellers";
import { BuildManagerDashboard } from "@/features/analytics/server/dashboard";
import type { ReportGranularity } from "@/features/analytics/server/periods";
import { BuildProductionReport } from "@/features/analytics/server/production";
import {
  BuildProfitability,
  DEFAULT_PROFITABILITY_WINDOW_DAYS,
} from "@/features/analytics/server/profitability";
import { BuildStockHealth } from "@/features/analytics/server/stock-health";
import { CanSeeCost } from "@/features/products/cost-access";
import { CreateGraphqlRoute } from "@/lib/api-handlers/graphql.handler";
import {
  AddBusinessDays,
  BusinessDateKey,
  StartOfBusinessDay,
} from "@/lib/business-time";
import { MAX_RANGE_DAYS, ValidateCustomRange } from "@/lib/date-range";

// Schema + resolver wiring only. The calculations live in
// src/features/analytics/server/*, where they're unit-tested without a
// database (Epic 21 split them out of this file). Money and kg values
// travel as Decimal strings; nullable figures mean "not computable" and
// the UI renders them as "—", never as 0.
const typeDefs = /* GraphQL */ `
  type HealthStatus {
    status: String!
    service: String!
    time: String!
  }

  type SalesTrendPoint {
    date: String!
    totalAmount: String!
    cashAmount: String!
    onAccountAmount: String!
    saleCount: Int!
  }

  type TodaySales {
    salesAmount: String!
    cashAmount: String!
    onAccountAmount: String!
    saleCount: Int!
    yesterdaySalesAmount: String!
  }

  type Receivables {
    owedToUs: String!
    customerCredit: String!
    debtorCount: Int!
    creditCount: Int!
  }

  type DashboardDebtor {
    accountId: String!
    customerId: String!
    customerName: String!
    balance: String!
    lastPaymentAt: String
  }

  enum AttentionSeverity {
    critical
    warning
    info
  }

  enum AttentionKind {
    NEGATIVE_STOCK
    OUT_OF_STOCK
    LOW_STOCK
    NO_PRICE
    NO_COST
    NEGATIVE_MATERIAL
    OUT_OF_MATERIAL
    LOW_MATERIAL
    STALE_DEBT
  }

  type AttentionItem {
    id: String!
    kind: AttentionKind!
    severity: AttentionSeverity!
    subjectName: String!
    href: String!
    materialKind: RawMaterialKind
    materialQuantity: String
    materialThreshold: String
    quantityCartons: String
    thresholdCartons: String
    daysOfCover: String
    amount: String
    lastPaymentAt: String
  }

  enum StockStatus {
    NEGATIVE
    OUT_OF_STOCK
    CRITICAL
    LOW
    HEALTHY
    OVERSTOCKED
    UNTRACKED
  }

  type StockStatusBucket {
    status: StockStatus!
    count: Int!
  }

  type ManagerDashboard {
    today: TodaySales!
    salesTrend: [SalesTrendPoint!]!
    salesTotalLast30Days: String!
    salesTotalPrior30Days: String!
    receivables: Receivables!
    topDebtors: [DashboardDebtor!]!
    stockDistribution: [StockStatusBucket!]!
    attention: [AttentionItem!]!
  }

  enum ReportGranularity {
    DAY
    WEEK
    MONTH
    CUSTOM
  }

  type MaterialProductionRow {
    materialId: String!
    materialName: String!
    # GENERAL (kg), CARTON (crt) or PACKET (pkt).
    kind: RawMaterialKind!
    openingKg: String!
    receivedKg: String!
    consumedKg: String!
    adjustedKg: String!
    closingKg: String!
    # Average daily use over the trend window, in the material's unit.
    avgDailyUse: String!
    # closingKg ÷ avgDailyUse; null when nothing was used.
    daysLeft: String
    # Packaging only: what the finished goods on hand need when sold.
    neededForStock: String
  }

  enum RawMaterialKind {
    GENERAL
    CARTON
    PACKET
  }

  enum CartonSize {
    NORMAL
    PLUS
  }

  # Finished goods in cartons; waxKg is the wax the produced cartons took.
  type ProductProductionRow {
    productId: String!
    productName: String!
    productSku: String!
    cartonSize: CartonSize!
    packetMaterialId: String
    cartonMaterialId: String
    openingCartons: String!
    producedCartons: String!
    soldCartons: String!
    adjustedCartons: String!
    closingCartons: String!
    waxKg: String!
  }

  enum WaxCheckStatus {
    UNDER
    OVER
    OK
    NOT_COUNTED
  }

  # Wax the output accounts for vs. wax actually used (from counts).
  type WaxCheck {
    status: WaxCheckStatus!
    expectedKg: String!
    actualKg: String!
    countCorrectionKg: String!
    gapKg: String!
    gapCartons: String!
    hasCount: Boolean!
  }

  type ProductionTrendPoint {
    periodKey: String!
    periodLabel: String!
    producedCartons: String!
    waxExpectedKg: String!
    waxActualKg: String!
    # Wax CONSUMED in the bucket (before count corrections).
    waxUsedKg: String!
    # Net packaging used by sales (SALE_USE + SALE_RESTORE − SALE_VOID).
    cartonsUsed: String!
    packetsUsed: String!
    packetsByMaterial: [PacketUse!]!
  }

  type PacketUse {
    materialId: String!
    name: String!
    quantity: String!
  }

  # Totals for the period before the selected one ("vs. last period").
  type ProductionPreviousTotals {
    periodLabel: String!
    waxUsedKg: String!
    cartonsUsed: String!
    packetsUsed: String!
  }

  # Packaging used per local day, whatever the granularity.
  type ProductionDailyUse {
    dateKey: String!
    label: String!
    cartonsUsed: String!
    packetsUsed: String!
  }

  type ProductionReport {
    granularity: ReportGranularity!
    periodLabel: String!
    periodStart: String!
    periodEnd: String!
    offset: Int!
    hasNext: Boolean!
    waxCheck: WaxCheck
    materials: [MaterialProductionRow!]!
    # Cartons and packets, in pieces; consumption is net packaging used
    # by sales.
    packaging: [MaterialProductionRow!]!
    products: [ProductProductionRow!]!
    trend: [ProductionTrendPoint!]!
    # Days the runway averages over.
    windowDays: Float!
    previous: ProductionPreviousTotals
    daily: [ProductionDailyUse!]!
  }

  type ProfitabilityStats {
    totalRevenue: String!
    costedRevenue: String!
    totalCost: String!
    totalProfit: String
    averageMarginPercent: String
    includedSaleCount: Int!
    excludedSaleCount: Int!
  }

  type MarginTrendPoint {
    date: String!
    label: String!
    revenue: String!
    profit: String
    marginPercent: String
  }

  type ProductMarginRow {
    productId: String!
    productName: String!
    productSku: String!
    currentPricePerCarton: String
    currentCostPerCarton: String
    currentMarginPercent: String
    realizedMarginPercent: String
    unitsSoldCartons: String!
    revenue: String!
    totalProfit: String
    uncostedSaleCount: Int!
  }

  type Profitability {
    periodDays: Int!
    stats: ProfitabilityStats!
    trend: [MarginTrendPoint!]!
    products: [ProductMarginRow!]!
  }

  type StockHealthRow {
    productId: String!
    productName: String!
    productSku: String!
    quantityCartons: String!
    thresholdCartons: String
    status: StockStatus!
    averageDailySalesCartons: String!
    daysOfCover: String
  }

  type MaterialHealthRow {
    materialId: String!
    materialName: String!
    kind: RawMaterialKind!
    quantity: String!
    threshold: String
    status: StockStatus!
  }

  type StockHealth {
    windowDays: Int!
    distribution: [StockStatusBucket!]!
    rows: [StockHealthRow!]!
    materials: [MaterialHealthRow!]!
  }

  type BestSellerRow {
    productId: String!
    productName: String!
    productSku: String!
    categoryName: String!
    unitsSoldCartons: String!
    revenue: String!
    priorUnitsSoldCartons: String!
    priorRevenue: String!
  }

  type BestSellers {
    periodDays: Int!
    byQuantity: [BestSellerRow!]!
    byRevenue: [BestSellerRow!]!
  }

  type Query {
    health: HealthStatus!
    dashboard: ManagerDashboard!
    productionReport(
      granularity: ReportGranularity!
      offset: Int
      from: String
      to: String
    ): ProductionReport!
    profitability(from: String, to: String): Profitability!
    stockHealth: StockHealth!
    bestSellers(from: String, to: String): BestSellers!
  }
`;

// Report windows (Epic 22): an explicit from/to (business-local dates,
// inclusive) or, when both are omitted, the trailing default window.
// Bounded so a crafted query can't scan years of sales in one request.
const RangeArgsSchema = z.object({
  from: z.iso.date().nullish(),
  to: z.iso.date().nullish(),
});
type RangeArgs = z.infer<typeof RangeArgsSchema>;

function CheckRange(args: RangeArgs, ctx: z.RefinementCtx) {
  if (!args.from && !args.to) return;
  const problem = ValidateCustomRange(
    { from: args.from ?? undefined, to: args.to ?? undefined },
    MAX_RANGE_DAYS,
  );
  if (problem) ctx.addIssue({ code: "custom", message: problem });
}

function ResolveRangeArgs(args: RangeArgs, defaultDays: number) {
  if (args.from && args.to) return { from: args.from, to: args.to };
  const today = StartOfBusinessDay(new Date());
  return {
    from: BusinessDateKey(AddBusinessDays(today, -(defaultDays - 1))),
    to: BusinessDateKey(today),
  };
}

const resolvers = {
  Query: {
    health: CreateGraphqlRoute({
      moduleName: "health",
      requiresAuth: { status: false },
      handler: async () => ({
        status: "ok",
        service: "adika-candle",
        time: new Date().toISOString(),
      }),
    }),
    dashboard: CreateGraphqlRoute({
      moduleName: "dashboard",
      requiresAuth: { status: true, permission: "analytics:read" },
      handler: async (_parent, _args, context) => {
        const dashboard = await BuildManagerDashboard();
        // "Has no cost" items point at cost data the viewer can't open.
        if (CanSeeCost(context.session?.permissions)) return dashboard;
        return {
          ...dashboard,
          attention: dashboard.attention.filter(
            (item) => item.kind !== "NO_COST",
          ),
        };
      },
    }),
    productionReport: CreateGraphqlRoute({
      moduleName: "analytics.productionReport",
      schema: z
        .object({
          granularity: z.enum(["DAY", "WEEK", "MONTH"]),
          offset: z.number().int().max(0).min(-120).nullish(),
        })
        .extend(RangeArgsSchema.shape)
        .superRefine(CheckRange),
      requiresAuth: { status: true, permission: "analytics:read" },
      handler: async (
        _parent,
        args: {
          granularity: ReportGranularity;
          offset?: number | null;
          from?: string | null;
          to?: string | null;
        },
      ) =>
        BuildProductionReport(
          args.granularity,
          args.offset ?? 0,
          args.from && args.to ? { from: args.from, to: args.to } : null,
        ),
    }),
    profitability: CreateGraphqlRoute({
      moduleName: "analytics.profitability",
      schema: RangeArgsSchema.superRefine(CheckRange),
      requiresAuth: { status: true, permission: "analytics:read" },
      // Profit and margin are cost data: analytics:read alone isn't enough.
      handler: async (_parent, args: RangeArgs, context) => {
        if (!CanSeeCost(context.session?.permissions)) {
          throw new GraphQLError("Forbidden", {
            extensions: { code: "FORBIDDEN", http: { status: 403 } },
          });
        }
        return BuildProfitability(
          ResolveRangeArgs(args, DEFAULT_PROFITABILITY_WINDOW_DAYS),
        );
      },
    }),
    stockHealth: CreateGraphqlRoute({
      moduleName: "analytics.stockHealth",
      requiresAuth: { status: true, permission: "analytics:read" },
      handler: async () => BuildStockHealth(),
    }),
    bestSellers: CreateGraphqlRoute({
      moduleName: "analytics.bestSellers",
      schema: RangeArgsSchema.superRefine(CheckRange),
      requiresAuth: { status: true, permission: "analytics:read" },
      handler: async (_parent, args: RangeArgs) =>
        BuildBestSellers(
          ResolveRangeArgs(args, DEFAULT_BEST_SELLERS_WINDOW_DAYS),
        ),
    }),
  },
};

const { handleRequest } = createYoga({
  schema: createSchema({ typeDefs, resolvers }),
  graphqlEndpoint: "/api/graphql",
});

function handler(request: NextRequest) {
  return handleRequest(request, {});
}

export { handler as GET, handler as POST };
