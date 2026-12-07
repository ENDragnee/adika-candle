export interface StepInstruction {
  step: number;
  title: string;
  instruction: string;
}

export interface PracticalScenario {
  title: string;
  scenario: string;
  steps: string[];
  result: string;
}

export interface TutorialSection {
  id: string;
  title: string;
  category:
    | "Loans & Credit"
    | "Sales"
    | "Finished Goods"
    | "Raw Materials"
    | "Pricing & Costing"
    | "Analytics"
    | "Activities"
    | "Roles & Access"
    | "Administration";
  badge: string;
  requiredPermissions: string[];
  summary: string;
  overview: string;
  keyRules: string[];
  stepByStep: StepInstruction[];
  practicalExample: PracticalScenario;
  highlight?: {
    title: string;
    description: string;
    flow: {
      label: string;
      detail: string;
      tone: "good" | "warning" | "info" | "neutral";
    }[];
  };
}

export const TUTORIAL_CATEGORIES = [
  "All",
  "Loans & Credit",
  "Sales",
  "Finished Goods",
  "Raw Materials",
  "Pricing & Costing",
  "Analytics",
  "Activities",
  "Roles & Access",
  "Administration",
] as const;

export type TutorialCategory = (typeof TUTORIAL_CATEGORIES)[number];

export const TUTORIAL_SECTIONS: TutorialSection[] = [
  {
    id: "two-way-loans",
    title: "Two-Way Customer Loans, Deposits & Advances",
    category: "Loans & Credit",
    badge: "Both-Way Loans",
    requiredPermissions: [
      "loan:record",
      "loan:manage",
      "customer:read",
      "customer:manage",
    ],
    summary:
      "Customer accounts work both ways: customers can carry a debt (owes factory) or maintain an advance deposit (factory owes customer). Overpayments automatically become deposits.",
    overview:
      "Adika Candle does not treat customer debt as one-directional. Each customer has an append-only LoanAccount where positive balances mean the customer owes the factory ('Owes you') and negative balances mean the customer paid in advance ('Credit with you'). When a customer pays more than their current debt, or explicitly deposits funds upfront, the surplus is preserved as store credit. When they later purchase candles on account, the system automatically draws from their credit balance first before adding any new debt.",
    keyRules: [
      "Balance Sign Convention: Positive (+) = Customer owes business; Negative (-) = Business owes customer (credit deposit); Zero (0) = Account settled.",
      "Upfront Advance: Record 'Advance from customer' (ADVANCE_FROM_CUSTOMER) to store pre-payments that customers can buy against.",
      "Automatic Overpayment Conversion: If a customer owes 200 ETB and pays 500 ETB via 'Payment received', balance becomes -300 ETB (customer credit).",
      "Automatic Credit Drawdown: On-account sales check the customer's balance. If credit exists, it creates an ADVANCE_REDEEMED entry up to the available credit, posting only the remainder as SALE_ON_CREDIT.",
      "Void Reversal Safety: If a sale that redeemed credit is voided, a reversing SALE_VOID ledger entry restores the spent credit back to the customer's deposit.",
      "Manager Corrections: Managers can record a 'Manual correction' (MANUAL_ADJUSTMENT) with an explicit increase or decrease direction to fix historical errors.",
    ],
    stepByStep: [
      {
        step: 1,
        title: "Record a customer deposit or payment",
        instruction:
          "Open Customers (/customers), pick a customer, and click 'Record payment'. Choose 'Advance received' if they are depositing money upfront, or 'Payment received' if paying toward a debt. Enter the amount in ETB.",
      },
      {
        step: 2,
        title: "Verify the customer balance",
        instruction:
          "Observe the before-and-after preview. If the payment exceeds what they owe, the preview shows their account transitioning into 'Credit with you'.",
      },
      {
        step: 3,
        title: "Sell against deposit credit",
        instruction:
          "Open Record Sale. Select the customer and choose 'On account' payment. The form displays 'Paid from customer's credit' and shows how much credit will be spent and how much (if any) remainder will become new debt.",
      },
      {
        step: 4,
        title: "Inspect the customer ledger",
        instruction:
          "On the customer detail page, open the 'Account history' tab. Notice the distinct entries: ADVANCE_FROM_CUSTOMER, ADVANCE_REDEEMED, SALE_ON_CREDIT, or SALE_VOID with full audit timestamps.",
      },
    ],
    practicalExample: {
      title: "Wholesaler Merkato overpays and buys candles later",
      scenario:
        "Wholesaler Merkato has an existing debt of ETB 1,200.00. Merkato visits the factory and deposits ETB 5,000.00 cash.",
      steps: [
        "Inventory clerk opens Merkato's profile and records a payment of ETB 5,000.00.",
        "The system applies a -5,000.00 ETB delta. Merkato's balance changes from +ETB 1,200.00 to -ETB 3,800.00 ('Credit with you').",
        "Two days later, Merkato orders 30 crt of candles totaling ETB 4,500.00 on account.",
        "The system draws the full ETB 3,800.00 credit (ADVANCE_REDEEMED) and posts only the remaining ETB 700.00 as new debt (SALE_ON_CREDIT).",
      ],
      result:
        "Merkato's new balance is +ETB 700.00 ('Owes you'). Both transactions are timestamped and auditable in the ledger.",
    },
    highlight: {
      title: "Lifecycle of a Two-Way Transaction",
      description: "How money moves between customer credit and debt",
      flow: [
        {
          label: "1. Deposit / Overpayment",
          detail: "Customer pays money -> Balance goes negative (Credit)",
          tone: "good",
        },
        {
          label: "2. Purchase on Account",
          detail: "Sale recorded -> Draws credit first (ADVANCE_REDEEMED)",
          tone: "info",
        },
        {
          label: "3. Excess Amount",
          detail: "Amount exceeding credit becomes debt (SALE_ON_CREDIT)",
          tone: "warning",
        },
        {
          label: "4. Void Reversal",
          detail: "If sale voided -> Credit returned to customer (SALE_VOID)",
          tone: "neutral",
        },
      ],
    },
  },
  {
    id: "sales-operations",
    title: "Sales Operations, Overselling & Voiding",
    category: "Sales",
    badge: "Core Workflow",
    requiredPermissions: ["sale:read", "sale:create", "sale:void"],
    summary:
      "Record cash or on-account candle sales in crt, pkt or both, to a named customer, with live price snapshots, oversell confirmations, and append-only voids.",
    overview:
      "All sales are recorded through a single unified flow, in the units the Admin allows (crt, pkt, or both) and always to a named customer (search by name, or add a new customer on the spot). Each sale snapshots the active price and cost at the exact moment of sale. Sales are single-product transactions that update finished goods stock atomically. When stock is low, the system prompts for explicit oversell confirmation. Mistakes are never deleted; sales are voided, reversing both stock and loan balances through audit entries.",
    keyRules: [
      "Sale units: the Admin chooses in System whether sales are entered in crt, pkt, or both (1 crt = 30 pkt = 240 pieces). pkt cost the crt price ÷ 30.",
      "Named customers: every sale has a customer. New buyers are added from the customer search in the Record Sale dialog.",
      "Payment Types: CASH (paid now) or LOAN ('On account' - added to what the customer owes, after any credit they have).",
      "Immutable Snapshots: the price (and, for margin reports, the cost) is snapshotted on the sale record, never recalculated retrospectively. Only roles with 'View prices' see a sale's price and total, and only roles with 'View costs' see its cost and profit. The Inventory Manager records sales by quantity and sees no prices.",
      "Oversell Guard: Selling more than the remaining stock triggers a 409 INSUFFICIENT_STOCK warning requiring explicit operator confirmation.",
      "Packaging Block: a sale that needs more crt or pkt than are on hand is refused (409 INSUFFICIENT_PACKAGING). The dialog names the short material and by how much; record the delivery under Materials first. Unlike the oversell guard, it can't be confirmed past.",
      "Void, Never Delete: Voiding a sale writes SALE_VOID stock and loan ledger entries, keeping the audit trail intact.",
      "Closed Period Lock: Sales created on or before a closed financial lock date cannot be voided or restored.",
    ],
    stepByStep: [
      {
        step: 1,
        title: "Find the customer",
        instruction:
          "Click 'Record sale'. Type the customer's name in the search box and pick them, or choose 'Add “…” as a new customer'.",
      },
      {
        step: 2,
        title: "Choose product, crt and payment",
        instruction:
          "Select the candle product (its price per crt is shown if you can view prices), enter the crt and/or pkt, and choose Cash or On account.",
      },
      {
        step: 3,
        title: "Review and submit",
        instruction:
          "Check the quantity and, if you can view prices, the price per crt, credit redeemed and total. If the sale is more than what remains, confirm the oversell prompt.",
      },
      {
        step: 4,
        title: "Void if mistaken",
        instruction:
          "If a sale was recorded in error, find it in the Sales list, click the row menu, select 'Void sale', and provide an explanatory reason.",
      },
    ],
    practicalExample: {
      title: "Recording a 50-crt sale with oversell confirmation",
      scenario:
        "Customer Gondor buys 50 crt of Spiral Candles. Only 40 crt remain on record.",
      steps: [
        "Clerk searches 'Gon', picks Gondor and enters 50 crt on account.",
        "System alerts that 50 crt is more than the 40 remaining.",
        "Clerk confirms physical candles are loaded on Gondor's truck and confirms oversell.",
        "Sale completes, stock drops to -10 crt (flagged as 'Negative' stock until a count or new production corrects it).",
      ],
      result:
        "Sale reference code generated, stock balance updated atomically, and Gondor's account updated.",
    },
  },
  {
    id: "finished-stock",
    title: "Finished Goods Stock & Factory Receiving",
    category: "Finished Goods",
    badge: "Inventory",
    requiredPermissions: ["stock:read", "stock:accept", "stock:adjust"],
    summary:
      "Accept finished candles from production in crt, see what remains in crt, pkt and pieces, and record verified stock counts.",
    overview:
      "Finished goods inventory uses a cached balance (StockBalance) paired with an append-only ledger (StockLedgerEntry). When factory workers finish candle batches, the inventory manager accepts them in crt. Each product is Normal (7 kg of wax per crt) or Plus (8.5 kg per crt); accepting stock takes that much wax off the wax balance automatically. Physical stock counts (in crt, pkt and pieces) write signed ADJUSTMENT entries rather than overriding tables, ensuring full traceability.",
    keyRules: [
      "crt in: production is accepted in crt only.",
      "Remaining shown three ways: e.g. '12 crt · 15 pkt · 3 pcs' (1 crt = 30 pkt, 1 pkt = 8 pieces).",
      "Automatic wax use: accepting N crt consumes N × 7 kg (Normal) or N × 8.5 kg (Plus) of wax.",
      "Wax Block: accepting stock is refused (409 INSUFFICIENT_WAX) when the wax balance can't cover the wax it uses. Record the wax delivery first.",
      "Statuses: IN_STOCK (> alert level), LOW_STOCK (<= alert level), OUT_OF_STOCK (= 0), NEGATIVE (< 0), and NOT_TRACKED.",
      "Physical Audits: counts record signed differences (e.g. -2 crt) with operator notes.",
    ],
    stepByStep: [
      {
        step: 1,
        title: "Accept production batch",
        instruction:
          "Go to Stock (/inventory/stock). Click 'Accept stock'. Select the candle product and enter the number of crt. The wax it used is shown and recorded for you.",
      },
      {
        step: 2,
        title: "View balance and history",
        instruction:
          "Managers can click any product row to see its complete stock ledger: accepts, sales, voids, and count adjustments.",
      },
      {
        step: 3,
        title: "Record a stock count",
        instruction:
          "Managers open a product's stock page and click 'Record stock count', entering crt, pkt and pieces physically on hand.",
      },
    ],
    practicalExample: {
      title: "Accepting morning production and adjusting damaged stock",
      scenario:
        "Factory floor delivers 200 crt of a Normal candle. 2 crt were damaged in transit.",
      steps: [
        "Inventory clerk accepts 200 crt; 1,400 kg of wax is taken off the wax balance automatically.",
        "Manager audits the floor, spots 2 crushed crt, and records a count of 198 crt with note 'Crushed crt discarded'.",
      ],
      result:
        "Remaining stock shows 198 crt. Both the receipt and the correction are permanently recorded in the ledger.",
    },
  },
  {
    id: "raw-materials-recipes",
    title: "Raw Materials & the Under-Production Check",
    category: "Raw Materials",
    badge: "Manufacturing",
    requiredPermissions: [
      "raw-material:read",
      "raw-material:record",
      "raw-material:manage",
    ],
    summary:
      "Record wax and kir deliveries; wax use follows automatically from production, and a wax count reveals any under-production.",
    overview:
      "Raw materials mirror finished goods: cached balances (RawMaterialBalance) backed by an append-only ledger (RawMaterialLedgerEntry). Only deliveries (RECEIVED) are entered by hand. Wax use is never typed in: a crt is almost all wax, so accepting stock consumes 7 kg per Normal crt and 8.5 kg per Plus crt (the kir/wick is negligible). A physical wax count then shows whether more wax was really used than the crt produced account for — under-production.",
    keyRules: [
      "Received only: staff record deliveries; consumption is automatic from accepted crt.",
      "Fixed rule: 200 Normal crt = 1,400 kg of wax; 100 Plus crt = 850 kg.",
      "Alert levels: every material has a low-stock alert level in its own unit (defaults: 10 kg for wax and kir, 20 crt for the crt, 60 pkt for each pkt), edited under Settings → Raw materials. Low materials show on the Dashboard, in Stock Health and under the bell.",
      "Wax counts: a count that finds less wax than recorded means wax went into something other than recorded crt.",
      "Under-production: Analytics → Production compares wax used against wax the produced crt need, by day, week or month.",
      "Packaging: crt (one shared by every product) and each product's pkt are materials too. Sales use them up automatically — 1 crt + 30 pkt per whole crt sold, 1 pkt per loose pkt — and voiding a sale gives them back.",
    ],
    stepByStep: [
      {
        step: 1,
        title: "Receive raw materials",
        instruction:
          "In Raw Materials (/inventory/materials), click 'Receive material', select Wax or Kir, and enter the kilograms delivered.",
      },
      {
        step: 2,
        title: "Accept production",
        instruction:
          "Accept finished crt on the Stock page as usual — the wax they used is taken off the wax balance automatically.",
      },
      {
        step: 3,
        title: "Count the wax",
        instruction:
          "A Manager opens the Wax material page and records a stock count of the wax physically left. Any difference is logged with the reason.",
      },
    ],
    practicalExample: {
      title: "Spotting 10 crt of under-production",
      scenario:
        "1,500 kg of wax is received. Production records 200 Normal crt, which take 1,400 kg on paper, leaving 100 kg recorded.",
      steps: [
        "At day end, the Manager counts the wax: only 30 kg is left.",
        "The count records a −70 kg correction.",
        "Analytics → Production shows 1,470 kg of wax used against 1,400 kg needed.",
      ],
      result:
        "The Production tab flags under-production of about 10 crt (70 kg ÷ 7 kg) for that day.",
    },
  },
  {
    id: "correcting-quantities",
    title: "Correcting a Mistyped Quantity",
    category: "Finished Goods",
    badge: "Corrections",
    // Managers correct; whoever accepts stock or records deliveries sees
    // the mark on their receipts and gets the bell message.
    requiredPermissions: [
      "stock:adjust",
      "stock:accept",
      "raw-material:record",
    ],
    summary:
      "Fix a number that was typed wrong on accepted stock or a material delivery, in place, with the pencil button on the history row.",
    overview:
      "When accepted stock or a delivery was entered with the wrong number (50 crt typed for 5), a Manager fixes that entry itself instead of adding a stock count. The entry takes the right figure, the balance and every later row's 'balance after' move by the difference, and for accepted stock the wax it used moves too. Reports then count what really came in on the day it came in. The first figure entered stays on the row and in the activity log, so nothing is lost.",
    keyRules: [
      "Pencil or stock count: use the pencil when the number was typed wrong. Use a stock count when the shelf doesn't match the records (breakage, loss, counting).",
      "What moves: the entry, the balance on hand, the 'balance after' of every later row and, for accepted stock, the wax it used. Nothing is added to the history.",
      "The mark: a corrected row reads 'Corrected · first entered as …', with the reason on hover (and underneath on the receipt lists).",
      "Only accepted stock and deliveries: a wrong sale is voided and recorded again; anything else is a stock count.",
      "Closed periods: an entry dated in a closed period can't be corrected.",
      "Below zero: lowering accepted stock may leave it below 0 when some was already sold; the dialog warns first and it still saves. A delivery can't be lowered below what is left (it was already used): record a stock count instead.",
      "More crt need the wax: raising accepted stock is refused when the wax can't cover it, like accepting stock.",
      "The recorder is told: whoever entered the figure gets a bell message with the old and new figure and the reason, unless they corrected it themselves.",
      "Last movement doesn't change: a correction fixes a figure, nothing moves, so 'Last movement' keeps the time of the last real movement.",
    ],
    stepByStep: [
      {
        step: 1,
        title: "Find the entry",
        instruction:
          "Open the product's stock page (or the material's page) and find the accepted stock or delivery in the History table.",
      },
      {
        step: 2,
        title: "Click the pencil",
        instruction:
          "Click the pencil next to the quantity. Enter the right quantity (crt for stock, the material's unit for a delivery) and what was wrong.",
      },
      {
        step: 3,
        title: "Check the balance change and save",
        instruction:
          "The dialog shows how much the balance moves and warns when it would go below 0. Click 'Save correction' (or 'Save anyway').",
      },
    ],
    practicalExample: {
      title: "50 crt typed instead of 5",
      scenario:
        "The Inventory Manager accepted 50 crt of Marel in the morning; only 5 came in. 4 crt were sold since.",
      steps: [
        "The Manager opens Marel's stock page and clicks the pencil on the 50 crt row.",
        "They enter 5 and 'Typed 50 instead of 5'. The dialog shows a balance change of −45 crt.",
        "On save, the row reads 5 crt with 'Corrected · first entered as 50 crt', the later sale rows move down by 45 crt, and 315 kg of wax goes back on the wax balance.",
      ],
      result:
        "Marel shows 1 crt on hand, Analytics → Production counts 5 crt for the morning, and the Inventory Manager gets a bell message about the change.",
    },
  },
  {
    id: "pricing-and-costing",
    title: "Product Pricing, Unit Costing & Profit Margins",
    category: "Pricing & Costing",
    badge: "Profitability",
    // Cost and margin are hidden from anyone without product:cost, so the
    // section is too (product:read alone isn't enough).
    requiredPermissions: ["product:manage", "product:cost"],
    summary:
      "Set time-versioned selling prices and production costs per crt to track exact profit margins across all candle products.",
    overview:
      "Profit tracking requires knowing both revenue and cost of goods. Adika Candle supports effective-dated Price and Cost models, both entered per crt. When you set a new price or cost, the system closes out the prior record with an effectiveTo timestamp and creates a new active record with effectiveTo: null. Sales automatically snapshot the active price and cost, allowing the Analytics Hub to calculate real gross margins without distorting historical sales.",
    keyRules: [
      "Time-Versioned: Setting a new price or cost never alters old sales; past sales retain the snapshot active when they occurred.",
      "Nullable Cost: If a product has no cost set, sales can still occur. Margin reports simply exclude uncosted sales rather than reporting an artificial 100% margin.",
      "Formula: Profit = (price per crt − cost per crt) × crt. Gross Margin % = (Profit / total) × 100.",
      "Manager-Only: Setting prices needs 'Manage products' and 'View prices' (product:price); seeing costs, margins and profit needs 'View costs' (product:cost). The Inventory Manager sees neither prices nor costs — they accept stock and record sales by quantity, in the app and the API.",
    ],
    stepByStep: [
      {
        step: 1,
        title: "Set product selling price",
        instruction:
          "Open product detail page. Under 'Price history', click 'Set new price'. Enter the new selling price per crt.",
      },
      {
        step: 2,
        title: "Set production cost",
        instruction:
          "Under the 'Cost history' tab, click 'Set new cost'. Input production cost per crt (materials + direct labor).",
      },
      {
        step: 3,
        title: "Monitor margin performance",
        instruction:
          "Visit /manager/analytics and open the 'Profitability' tab to see gross profit and margin percentages by product and timeframe.",
      },
    ],
    practicalExample: {
      title: "Raw material price increase leads to cost adjustment",
      scenario:
        "Wax import prices rise. Cost per crt of a Normal candle rises from 490 ETB to 595 ETB. Selling price rises from 770 ETB to 910 ETB.",
      steps: [
        "Manager opens the product's detail page.",
        "Sets new price to 910 ETB per crt and new cost to 595 ETB per crt.",
        "Prior sales remain recorded at the old price and cost.",
        "New sales record a margin of 315 ETB per crt (34.6% margin).",
      ],
      result:
        "Historical profit reports remain 100% accurate; future sales reflect updated margins.",
    },
  },
  {
    id: "analytics-reports",
    title: "Analytics Hub & Daily Factory Reports",
    category: "Analytics",
    badge: "Reports",
    requiredPermissions: ["analytics:read"],
    summary:
      "Access factory production reports modeled after the paper Daily Stock Report, profitability metrics, stock health alerts, and best sellers.",
    overview:
      "The Analytics Hub (/manager/analytics) replaces old paper logsheets with automated, real-time reporting. All reporting calculations run in tested, pure math functions aligned to the business timezone (Africa/Addis_Ababa). Four tabs give complete operational visibility: Production (mirroring the paper report), Profitability (costed revenue and margins), Stock Health (low stock and negative inventory), and Best Sellers (top performers).",
    keyRules: [
      "Factory Paper Alignment: The Production tab reproduces the paper Daily Stock Report: Opening + Produced − Sold ± Count corrections = Closing, in crt.",
      "Units: reports default to crt and can switch to pkt or pieces (1 crt = 30 pkt = 240 pieces).",
      "Under-production: the Production tab compares wax used against what the crt produced need, and flags a deficit.",
      "Timezone Standard: All calendar day, week, and month buckets calculate in Africa/Addis_Ababa (EAT) so 01:30 AM sales fall on the proper factory day.",
      "Void Exclusion: Voided sales (voidedAt != null) are strictly excluded from all revenue, volume, and margin calculations.",
      "Date Range Filter: Quick presets (Today, Yesterday, Last 7 Days, This Month) or custom calendar ranges.",
    ],
    stepByStep: [
      {
        step: 1,
        title: "Review daily production balance",
        instruction:
          "Open /manager/analytics and view the 'Production' tab. Check Opening, Produced, Sold and Closing crt, and the wax under-production banner.",
      },
      {
        step: 2,
        title: "Analyze profit & margins",
        instruction:
          "Switch to 'Profitability' tab. Review gross revenue, cost of goods sold (COGS), net gross profit, and overall margin percentage.",
      },
      {
        step: 3,
        title: "Audit stock health",
        instruction:
          "Open 'Stock Health' tab to find items running below safety thresholds or products requiring replenishment.",
      },
    ],
    practicalExample: {
      title: "Generating the weekly factory stock report",
      scenario:
        "Factory manager needs to present weekly inventory movements and sales margins to the managing director.",
      steps: [
        "Selects 'This Month' or 'Last 7 Days' on the date-range filter.",
        "Production tab confirms 1,700 crt produced, 1,500 sold, no wax deficit, and the closing balance matches the warehouse floor.",
        "Profitability tab confirms gross margin averaged 32.4% over costed products.",
      ],
      result: "Data exportable or printable for factory management meetings.",
    },
  },
  {
    id: "activity-audit-log",
    title: "Activity Log & Comprehensive Audit Trail",
    category: "Activities",
    badge: "Auditability",
    requiredPermissions: ["activity:read"],
    summary:
      "Full transparency: every change across sales, loans, stock, and user accounts is logged with actor names, timestamps, and severity levels.",
    overview:
      "Every mutation across the API writes an append-only row to the Log table. Better-auth lifecycle hooks also record user sign-ins and sign-outs. The Activities page (/manager/activities) offers cursor-paginated browsing with filters by action, entity type, and severity. Changes capture old and new values so administrators can trace exactly who modified what.",
    keyRules: [
      "Automatic Logging: API handler wrapper CreateApiRoute writes activity rows automatically after successful mutations.",
      "Severities: INFO (routine sales, receipts), WARN (manual adjustments, voided sales, role modifications), ERROR (failed security actions).",
      "Actor Attribution: Records createdById and maps it to live display user names.",
      "Cursor Pagination: High-performance pagination using (createdAt, id) cursors.",
    ],
    stepByStep: [
      {
        step: 1,
        title: "Open Activities feed",
        instruction:
          "Go to /manager/activities to view the timeline of all system events, newest first.",
      },
      {
        step: 2,
        title: "Filter by severity or entity",
        instruction:
          "Filter by 'WARN' to quickly audit manual loan corrections, voided sales, or permission updates.",
      },
      {
        step: 3,
        title: "Inspect event details",
        instruction:
          "Click on any activity row to view the full payload of changes, notes, and the user who performed it.",
      },
    ],
    practicalExample: {
      title: "Auditing a loan balance manual adjustment",
      scenario:
        "A customer balance shows a sudden drop of 1,500 ETB. The accountant verifies why.",
      steps: [
        "Accountant visits Activities, filters by entity 'Customer'.",
        "Spots a WARN entry: 'Manager corrected the balance by -1,500 ETB for Gondor'.",
        "Clicks entry to view attached note: 'Transferred bank wire #98421 confirmed by CBE'.",
      ],
      result: "Full accountability without guesswork.",
    },
  },
  {
    id: "roles-and-access",
    title: "Users, Custom Roles & Access Containment",
    category: "Roles & Access",
    badge: "Security",
    requiredPermissions: ["user:manage", "role:manage"],
    summary:
      "Manage staff accounts, assign granular permissions, create custom roles, and enforce strict access containment.",
    overview:
      "Access control is permission-based rather than hardcoded to role titles. Built-in roles include ADMIN, MANAGER, and INVENTORY_MANAGER. You can also create custom roles (e.g., 'Senior Sales Clerk', 'Auditor') with bespoke permissions. Navigation sidebars and API routes strictly respect held permissions. Crucially, access containment guarantees that a user cannot grant or alter any permission they do not hold themselves.",
    keyRules: [
      "Access Containment: No user can grant a permission they do not have, nor can they edit a role containing permissions higher than their own.",
      "Dynamic Navigation: The sidebar dynamically adapts to whatever permissions the user holds (BuildNavItems).",
      "Self-Lockout Prevention: The system prohibits removing role:manage or user:manage from your own role.",
      "Password Reset Policy: Manager resets trigger a forced password change (mustChangePassword) on next login.",
    ],
    stepByStep: [
      {
        step: 1,
        title: "Create a user account",
        instruction:
          "Go to /manager/users and click 'New user'. Enter their name, unique username, and assign a role.",
      },
      {
        step: 2,
        title: "Create or tweak a custom role",
        instruction:
          "Go to /manager/roles, click 'Create role', and toggle specific permissions on or off (e.g. allow sales and stock read, disable voids).",
      },
      {
        step: 3,
        title: "Unlock locked accounts",
        instruction:
          "If an employee fails too many password attempts, their card flags 'Locked'. A manager can click 'Unlock account'.",
      },
    ],
    practicalExample: {
      title: "Setting up a Junior Sales Clerk role",
      scenario:
        "Factory hires a temporary clerk who should record sales and accept stock, but cannot void sales or adjust loan balances.",
      steps: [
        "Manager creates role 'Sales Clerk'.",
        "Checks permissions: sale:create, sale:read, stock:read, customer:read.",
        "Leaves unchecked: sale:void, loan:manage, stock:adjust.",
        "Assigns new employee to 'Sales Clerk'.",
      ],
      result:
        "The employee sees only Sales, Stock, and Customers. 'Void' buttons and 'Manual adjustment' dialogs are hidden and API-gated.",
    },
  },
  {
    id: "system-administration",
    title: "System Administration, Sessions & Closed Periods",
    category: "Administration",
    badge: "Admin Only",
    requiredPermissions: ["system:manage", "session:manage"],
    summary:
      "Admin controls: manage active device sessions, configure brute-force lockout thresholds, lock closed accounting periods, and download full backups.",
    overview:
      "The System module (/manager/system) is reserved for top administrators. It houses safeguards critical for enterprise accounting integrity: Closed Accounting Periods ensure past financial reports cannot be tampered with by back-dated voids; Maintenance Mode safely locks out non-admin staff during database maintenance; and the Backup utility provides instantaneous JSON data exports.",
    keyRules: [
      "Closed Period Lock: Any sale recorded on or prior to the closed period date cannot be voided or restored under any circumstances.",
      "Session Control: Active logins across phones, tablets, and desktop browsers are listed on /manager/sessions with remote kill options.",
      "Account Lockout: Configurable threshold (e.g. 5 failed attempts locks account for 30 minutes).",
      "Maintenance Mode: Shuts out non-exempt roles with a maintenance screen while admin performs upgrades.",
      "Data Backup: One-click export of complete factory database into JSON format.",
    ],
    stepByStep: [
      {
        step: 1,
        title: "Close a financial period",
        instruction:
          "Navigate to /manager/system. Under 'Closed periods', set the lock date to the end of last month. Sales prior to this date become permanent.",
      },
      {
        step: 2,
        title: "Audit and revoke active sessions",
        instruction:
          "Go to /manager/sessions. View all active user devices, IP addresses, and browsers. Click 'Revoke' to disconnect any unrecognized session.",
      },
      {
        step: 3,
        title: "Export backup",
        instruction:
          "Under /manager/system, click 'Download JSON backup' to create an off-site archive of customers, sales, stock, and ledger history.",
      },
    ],
    practicalExample: {
      title: "Month-end accounting closure",
      scenario:
        "Accountants complete month-end reconciliation for October. All figures are audited and tax reports submitted.",
      steps: [
        "Administrator visits /manager/system.",
        "Sets closed period lock date to 'October 31'.",
        "Attempts to void an October sale are immediately blocked by the system with 400 PERIOD_CLOSED.",
      ],
      result:
        "Guarantees books match tax filings and protects historical accounting records.",
    },
  },
];
