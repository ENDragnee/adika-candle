import { BuildNavRoutes, type NavRoute } from "@/lib/nav-routes";
import {
  ACCOUNT_TRIGGER_TOUR_ID,
  NAV_MORE_TOUR_ID,
  NavTourId,
  TOUR_TARGETS,
} from "./tour-elements";

// The product tour (Epic 20), built per user from what they can actually
// open and do. Pure data and selection only, so it stays testable; the
// driver.js wiring lives in use-product-tour.ts.
//
// How a user's tour is put together (SelectTourSteps):
// 1. Top bar, then the bell.
// 2. One step per sidebar item the user really has (BuildNavRoutes, the
//    same list the sidebar renders), in sidebar order. Custom roles get a
//    tour too, since nothing here keys on role names.
// 3. Right after each nav step, that page's own steps (TOUR_PAGES), kept
//    only if the user holds one of the step's permissions. The tour opens
//    the page first (`route`).
// 4. The account menu, where the tour restarts.
//
// A step must never point at an element the user can't see, or the tour
// waits on it. So page steps only target elements that page always
// renders for someone holding the step's permission. Things that only
// exist on a detail page or inside a row menu (the correction pencil,
// "Void sale") are described from the list page, pointing at the top bar.

export interface TourStepDef {
  // Unique within one tour.
  id: string;
  // The `data-tour` id the popover points at.
  target: string;
  // Tried when `target` isn't visible (a nav link folded into the mobile
  // bottom bar's "More" menu).
  fallbackTarget?: string;
  title: string;
  description: string;
  // Page to open before the step shows. Nav, top bar, bell and account
  // steps need none: they are on every page.
  route?: string;
  // Shown to users holding at least one of these. Omitted = everyone.
  permission?: string[];
}

// A step that belongs to one page. Its route is the page's href.
type PageStepDef = Omit<TourStepDef, "route" | "fallbackTarget">;

interface TourPageDef {
  // Text for the nav step that points at this page's sidebar link.
  nav: string;
  steps?: PageStepDef[];
}

function HasAny(permissions: string[], required: string[] | undefined) {
  return (
    !required ||
    required.length === 0 ||
    required.some((name) => permissions.includes(name))
  );
}

const TOP_BAR = TOUR_TARGETS.topBar;

// ---------------------------------------------------------------------------
// Shared page steps (the Manager and Inventory pages of one feature render
// the same buttons).
// ---------------------------------------------------------------------------

const RECORD_SALE: PageStepDef = {
  id: "record-sale",
  target: TOUR_TARGETS.recordSale,
  title: "Record sale",
  description:
    "Sell to a named customer, for cash or on account. “Sold on” is today unless you pick the day it really happened.",
  permission: ["sale:create"],
};

const SOLD_DAY: PageStepDef = {
  id: "sold-day",
  target: TOP_BAR,
  title: "Wrong sold day?",
  description:
    "Open the sale's details and change its sold day. Reports count the sale on that day.",
  permission: ["sale:create"],
};

const ACCEPT_STOCK: PageStepDef = {
  id: "accept-stock",
  target: TOUR_TARGETS.acceptStock,
  title: "Accept stock",
  description:
    "Record crt that came off the line; the wax they used is taken off for you. Pick “Received on” if they came in on an earlier day.",
  permission: ["stock:accept"],
};

const RECEIVE_MATERIAL: PageStepDef = {
  id: "receive-material",
  target: TOUR_TARGETS.receiveMaterial,
  title: "Receive material",
  description:
    "Record a delivery of wax, kir, crt or pkt and the day it arrived. Wax used in production is never typed in.",
  permission: ["raw-material:record"],
};

const RECORD_PAYMENT: PageStepDef = {
  id: "record-payment",
  target: TOP_BAR,
  title: "Payments and advances",
  description:
    "Open a customer and choose “Record payment”. Paying more than they owe leaves credit for their next sales.",
  permission: ["loan:record", "loan:manage"],
};

// ---------------------------------------------------------------------------
// Every page the tour knows, by sidebar href. A page missing here still
// gets a nav step (with a plain description), so a new route never breaks
// the tour; add its text here.
// ---------------------------------------------------------------------------

export const TOUR_PAGES: Record<string, TourPageDef> = {
  "/manager/dashboard": {
    nav: "Your landing page: today's sales, what needs your attention, stock status and who owes you.",
  },
  "/inventory/dashboard": {
    nav: "Your landing page: a snapshot of stock and what came in and went out today.",
  },
  "/manager/sales": {
    nav: "Every sale, with filters by day, customer and product, and totals for what you filter to.",
    steps: [
      RECORD_SALE,
      SOLD_DAY,
      {
        id: "void-sale",
        target: TOP_BAR,
        title: "Void a sale",
        description:
          "Use “Void sale” in a sale's row menu, with a reason. Its stock, crt, pkt and customer balance go back; the record stays.",
        permission: ["sale:void"],
      },
      {
        id: "restore-sale",
        target: TOP_BAR,
        title: "Restore a voided sale",
        description:
          "The same menu restores a voided sale. Neither works on a sale in a closed period.",
        permission: ["sale:restore"],
      },
    ],
  },
  "/inventory/sales": {
    nav: "The sales you've recorded.",
    steps: [RECORD_SALE, SOLD_DAY],
  },
  "/manager/stock": {
    nav: "What's on hand for every product in crt · pkt · pcs, and whether it is running low.",
    steps: [
      ACCEPT_STOCK,
      {
        id: "stock-count",
        target: TOP_BAR,
        title: "Stock counts",
        description:
          "Open a product and record a count of what's really on the shelf. The difference is logged with your note.",
        permission: ["stock:adjust"],
      },
      {
        id: "stock-correction",
        target: TOP_BAR,
        title: "Fix a mistyped quantity",
        description:
          "In a product's history, the pencil on an accepted row corrects its quantity. Later balances and the wax used follow.",
        permission: ["stock:adjust"],
      },
    ],
  },
  "/inventory/stock": {
    nav: "What's on hand for every product, in crt · pkt · pcs.",
    steps: [
      ACCEPT_STOCK,
      {
        id: "stock-receipts",
        target: TOUR_TARGETS.stockReceipts,
        title: "Recently accepted",
        description:
          "Each batch and the day it came in; fix a wrong day here. A batch someone corrected shows “Corrected · first entered as …” and why.",
      },
    ],
  },
  "/manager/materials": {
    nav: "Wax, kir, crt and pkt on hand, each in its own unit, with its history.",
    steps: [
      RECEIVE_MATERIAL,
      {
        id: "material-count",
        target: TOP_BAR,
        title: "Counts and corrections",
        description:
          "Open a material to record a count. The pencil on a delivery row fixes a mistyped quantity.",
        permission: ["stock:adjust"],
      },
    ],
  },
  "/inventory/materials": {
    nav: "Wax, kir, crt and pkt on hand. Sales use up crt and pkt automatically.",
    steps: [
      RECEIVE_MATERIAL,
      {
        id: "material-receipts",
        target: TOUR_TARGETS.materialReceipts,
        title: "Recent deliveries",
        description:
          "Each delivery and the day it arrived; fix a wrong day here. Corrected deliveries show what was first entered and why.",
      },
    ],
  },
  "/manager/customers": {
    nav: "Standing customers. Open one for their account history.",
    steps: [
      RECORD_PAYMENT,
      {
        id: "balance-correction",
        target: TOP_BAR,
        title: "Correct a balance",
        description:
          "A customer's page also has “Correct balance” for a past mistake. It needs a note and shows in Activities.",
        permission: ["loan:manage"],
      },
    ],
  },
  "/inventory/customers": {
    nav: "Your customers, what each owes and any credit they have.",
    steps: [RECORD_PAYMENT],
  },
  "/manager/loans": {
    nav: "Who owes you, who has credit with you, and when each customer last paid.",
  },
  "/manager/analytics": {
    nav: "Reports for any date range, in crt, pkt or pieces.",
    steps: [
      {
        id: "analytics-production",
        target: TOUR_TARGETS.analyticsTabs,
        title: "Report tabs",
        description:
          "Production follows the paper Daily Stock Report and flags wax under-production. Its views add usage, runway, crt, pkt and a wax check.",
      },
      {
        id: "analytics-profit",
        target: TOUR_TARGETS.analyticsTabs,
        title: "Profitability",
        description:
          "Revenue, cost and margin per product. Only sales with a cost count toward margin.",
        permission: ["product:cost"],
      },
    ],
  },
  "/manager/activities": {
    nav: "Everything anyone changed, and every sign-in, newest first.",
  },
  "/manager/products": {
    nav: "Everything you sell. Open a product for its price history and low-stock alert level.",
    steps: [
      {
        id: "create-product",
        target: TOUR_TARGETS.createProduct,
        title: "New product",
        description:
          "Add a product. Its own crt and pkt materials are made with it.",
        permission: ["product:manage"],
      },
      {
        id: "product-pricing",
        target: TOP_BAR,
        title: "Price and alert level",
        description:
          "On a product's page, “Set new price” starts a new price per crt; past sales keep theirs. Its low-stock alert level is set there too.",
        permission: ["product:manage"],
      },
      {
        id: "product-cost",
        target: TOP_BAR,
        title: "Cost and margin",
        description:
          "A product's cost history sits beside its prices. Cost and margin show only to roles that can view costs.",
        permission: ["product:cost"],
      },
    ],
  },
  "/manager/categories": {
    nav: "Group products into categories.",
  },
  "/manager/settings": {
    nav: "Factory-wide settings that rarely change.",
    steps: [
      {
        id: "material-settings",
        target: TOUR_TARGETS.settingsLinks,
        title: "Raw materials and alert levels",
        description:
          "Add materials and set each one's low-stock alert level in its own unit: kg, crt or pkt.",
      },
    ],
  },
  "/manager/users": {
    nav: "Create accounts, assign roles, reset passwords and unlock locked accounts.",
  },
  "/manager/roles": {
    nav: "Build custom roles from single permissions. The sidebar and this tour follow them.",
  },
  "/manager/sessions": {
    nav: "Admin only: see every signed-in device and sign any of them out.",
  },
  "/manager/system": {
    nav: "Admin only: sign-in lockout, maintenance mode, log retention and backups.",
    steps: [
      {
        id: "closed-periods",
        target: TOP_BAR,
        title: "Closed periods",
        description:
          "Close a period once its books are done. Nothing on or before that day can be voided, restored, backdated or corrected.",
        permission: ["system:manage"],
      },
      {
        id: "sale-units",
        target: TOP_BAR,
        title: "Sale units",
        description:
          "Choose whether sales are entered in crt, pkt or both. Everyone's Record sale follows it.",
        permission: ["system:manage"],
      },
    ],
  },
  "/tutorial": {
    nav: "Step-by-step guides with worked examples, for what your role can do.",
  },
  "/legend": {
    nav: "What every term, status and history entry means.",
  },
};

const TOP_BAR_STEP: TourStepDef = {
  id: "topbar",
  target: TOP_BAR,
  title: "Top bar",
  description:
    "Shows the page you're on. Detail pages add a link back to their list.",
};

const BELL_STEP: TourStepDef = {
  id: "notifications",
  target: TOUR_TARGETS.bell,
  title: "Notifications",
  description:
    "Products and materials at or below their alert level show here, with messages you may have missed.",
};

// Anyone who enters stock or deliveries can be told about a correction.
const CORRECTION_NOTICE_STEP: TourStepDef = {
  id: "correction-notices",
  target: TOUR_TARGETS.bell,
  title: "Correction notices",
  description:
    "If someone corrects a quantity you entered, a notice here links to that entry.",
  permission: ["stock:accept", "raw-material:record"],
};

const ACCOUNT_STEP: TourStepDef = {
  id: "account",
  target: ACCOUNT_TRIGGER_TOUR_ID,
  title: "That's the tour",
  description:
    "Restart it from this menu any time. The Tutorial and Legend have the details.",
};

function NavStep(route: NavRoute): TourStepDef {
  return {
    id: NavTourId(route.href),
    target: NavTourId(route.href),
    fallbackTarget: NAV_MORE_TOUR_ID,
    title: route.label,
    description: TOUR_PAGES[route.href]?.nav ?? `Open ${route.label}.`,
    permission: route.permission,
  };
}

// The whole tour for one user, in the order it runs.
export function SelectTourSteps(
  role: string | null | undefined,
  permissions: string[],
): TourStepDef[] {
  // Same rule as HomeRouteFor: no role, or no page to open, no tour.
  if (!role) return [];
  const routes = BuildNavRoutes(role, permissions);
  if (!routes.some((route) => route.permission.length > 0)) return [];

  const steps: TourStepDef[] = [TOP_BAR_STEP, BELL_STEP];
  if (HasAny(permissions, CORRECTION_NOTICE_STEP.permission)) {
    steps.push(CORRECTION_NOTICE_STEP);
  }

  for (const route of routes) {
    steps.push(NavStep(route));
    for (const step of TOUR_PAGES[route.href]?.steps ?? []) {
      if (!HasAny(permissions, step.permission)) continue;
      steps.push({
        ...step,
        id: `${route.href}#${step.id}`,
        route: route.href,
      });
    }
  }

  steps.push(ACCOUNT_STEP);
  return steps;
}
