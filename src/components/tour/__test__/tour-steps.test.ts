import { describe, expect, it } from "vitest";
import {
  BuildNavRoutes,
  INVENTORY_ROUTES,
  MANAGER_ROUTES,
} from "@/lib/nav-routes";
import { ROLES } from "@/lib/roles";
import {
  ACCOUNT_TRIGGER_TOUR_ID,
  NAV_MORE_TOUR_ID,
  NavTourId,
  TOUR_TARGETS,
} from "../tour-elements";
import { SelectTourSteps, TOUR_PAGES, type TourStepDef } from "../tour-steps";

// Mirrors prisma/seed.ts.
const ALL_PERMISSIONS = [
  "analytics:read",
  "activity:read",
  "product:read",
  "product:manage",
  "product:cost",
  "category:manage",
  "stock:read",
  "stock:accept",
  "stock:adjust",
  "customer:read",
  "customer:create",
  "customer:manage",
  "loan:record",
  "loan:manage",
  "sale:create",
  "sale:read",
  "sale:void",
  "sale:restore",
  "user:manage",
  "role:manage",
  "session:manage",
  "system:manage",
  "raw-material:read",
  "raw-material:record",
  "raw-material:manage",
];
const ADMIN_ONLY = ["session:manage", "system:manage", "sale:restore"];
const MANAGER = ALL_PERMISSIONS.filter((name) => !ADMIN_ONLY.includes(name));
const INVENTORY_MANAGER = [
  "stock:read",
  "stock:accept",
  "product:read",
  "sale:create",
  "sale:read",
  "customer:read",
  "customer:create",
  "loan:record",
  "raw-material:read",
  "raw-material:record",
];

const CUSTOM_ROLE = "SALES_CLERK";

function Ids(steps: TourStepDef[]) {
  return steps.map((step) => step.id);
}

// What every tour must satisfy, whoever it is for.
function ExpectSafeTour(
  role: string,
  permissions: string[],
  steps: TourStepDef[],
) {
  const navHrefs = BuildNavRoutes(role, permissions).map((r) => r.href);
  const knownTargets = new Set<string>([
    ...Object.values(TOUR_TARGETS),
    ACCOUNT_TRIGGER_TOUR_ID,
    ...navHrefs.map(NavTourId),
  ]);

  expect(new Set(Ids(steps)).size).toBe(steps.length);
  for (const step of steps) {
    // Only pages the user can open, only elements that exist.
    if (step.route) expect(navHrefs).toContain(step.route);
    expect(knownTargets.has(step.target)).toBe(true);
    if (step.fallbackTarget) expect(step.fallbackTarget).toBe(NAV_MORE_TOUR_ID);
    // Only steps the user may act on.
    if (step.permission && step.permission.length > 0) {
      expect(step.permission.some((p) => permissions.includes(p))).toBe(true);
    }
    // crt / pkt only in user-facing text.
    expect(`${step.title} ${step.description}`).not.toMatch(/carton|packet/i);
  }
}

describe("SelectTourSteps", () => {
  it("gives a role with no permissions no tour", () => {
    expect(SelectTourSteps(ROLES.MANAGER, [])).toEqual([]);
    expect(SelectTourSteps(null, ALL_PERMISSIONS)).toEqual([]);
  });

  it("walks the Manager's own sidebar, each page followed by its steps", () => {
    const steps = SelectTourSteps(ROLES.MANAGER, MANAGER);
    ExpectSafeTour(ROLES.MANAGER, MANAGER, steps);

    const ids = Ids(steps);
    expect(ids.slice(0, 3)).toEqual([
      "topbar",
      "notifications",
      "correction-notices",
    ]);
    expect(ids.at(-1)).toBe("account");
    expect(ids).toEqual(
      expect.arrayContaining([
        "/manager/sales#record-sale",
        "/manager/sales#sold-day",
        "/manager/sales#void-sale",
        "/manager/stock#accept-stock",
        "/manager/stock#stock-count",
        "/manager/stock#stock-correction",
        "/manager/materials#receive-material",
        "/manager/materials#material-count",
        "/manager/customers#record-payment",
        "/manager/customers#balance-correction",
        "/manager/analytics#analytics-production",
        "/manager/analytics#analytics-profit",
        "/manager/products#create-product",
        "/manager/products#product-pricing",
        "/manager/products#product-cost",
        "/manager/settings#material-settings",
        NavTourId("/manager/loans"),
        NavTourId("/tutorial"),
        NavTourId("/legend"),
      ]),
    );
    // Admin-only.
    expect(ids).not.toContain(NavTourId("/manager/system"));
    expect(ids).not.toContain(NavTourId("/manager/sessions"));
    expect(ids).not.toContain("/manager/sales#restore-sale");
    expect(ids).not.toContain("/manager/system#closed-periods");

    // A page's steps come right after its nav step.
    const salesNav = ids.indexOf(NavTourId("/manager/sales"));
    expect(ids[salesNav + 1]).toBe("/manager/sales#record-sale");
    expect(steps[salesNav + 1].route).toBe("/manager/sales");
  });

  it("adds the Admin's system steps", () => {
    const steps = SelectTourSteps(ROLES.ADMIN, ALL_PERMISSIONS);
    ExpectSafeTour(ROLES.ADMIN, ALL_PERMISSIONS, steps);
    expect(Ids(steps)).toEqual(
      expect.arrayContaining([
        "/manager/sales#restore-sale",
        NavTourId("/manager/sessions"),
        NavTourId("/manager/system"),
        "/manager/system#closed-periods",
        "/manager/system#sale-units",
      ]),
    );
  });

  it("shows the Inventory Manager their daily work, receipt lists and notices", () => {
    const steps = SelectTourSteps(ROLES.INVENTORY_MANAGER, INVENTORY_MANAGER);
    ExpectSafeTour(ROLES.INVENTORY_MANAGER, INVENTORY_MANAGER, steps);

    const ids = Ids(steps);
    expect(ids).toEqual(
      expect.arrayContaining([
        "correction-notices",
        "/inventory/sales#record-sale",
        "/inventory/sales#sold-day",
        "/inventory/stock#accept-stock",
        "/inventory/stock#stock-receipts",
        "/inventory/materials#receive-material",
        "/inventory/materials#material-receipts",
        "/inventory/customers#record-payment",
      ]),
    );
    // Nothing they can't do.
    for (const id of ids) {
      expect(id).not.toMatch(
        /void|restore|stock-count|correction$|analytics|product-|create-product/,
      );
    }
    // product:read opens the Products list, read-only.
    expect(ids).toContain(NavTourId("/manager/products"));
  });

  it("builds a tour for a custom role from its single permissions", () => {
    const permissions = ["sale:read", "sale:create"];
    const steps = SelectTourSteps(CUSTOM_ROLE, permissions);
    ExpectSafeTour(CUSTOM_ROLE, permissions, steps);
    expect(Ids(steps)).toEqual([
      "topbar",
      "notifications",
      NavTourId("/inventory/sales"),
      "/inventory/sales#record-sale",
      "/inventory/sales#sold-day",
      NavTourId("/tutorial"),
      NavTourId("/legend"),
      "account",
    ]);
  });

  it("follows a custom role into Manager pages it was granted", () => {
    const permissions = ["stock:read", "analytics:read"];
    const steps = SelectTourSteps(CUSTOM_ROLE, permissions);
    ExpectSafeTour(CUSTOM_ROLE, permissions, steps);
    const ids = Ids(steps);
    expect(ids).toContain("/manager/analytics#analytics-production");
    expect(ids).not.toContain("/manager/analytics#analytics-profit");
    // Read-only stock: the receipt list, but no Accept button step.
    expect(ids).toContain("/inventory/stock#stock-receipts");
    expect(ids).not.toContain("/inventory/stock#accept-stock");
    expect(ids).not.toContain("correction-notices");
  });

  it("is safe for every single-permission custom role", () => {
    for (const permission of ALL_PERMISSIONS) {
      const steps = SelectTourSteps(CUSTOM_ROLE, [permission]);
      ExpectSafeTour(CUSTOM_ROLE, [permission], steps);
    }
  });
});

describe("TOUR_PAGES", () => {
  it("describes every sidebar page, and only those", () => {
    const hrefs = new Set(
      [...MANAGER_ROUTES, ...INVENTORY_ROUTES].map((route) => route.href),
    );
    expect(new Set(Object.keys(TOUR_PAGES))).toEqual(hrefs);
  });

  it("keeps every step to at most two short sentences", () => {
    const texts = Object.values(TOUR_PAGES).flatMap((page) => [
      page.nav,
      ...(page.steps ?? []).map((step) => step.description),
    ]);
    for (const text of texts) {
      const sentences = text.split(/[.!?](?:\s|$)/).filter((s) => s.trim());
      expect(sentences.length).toBeLessThanOrEqual(2);
      expect(text.length).toBeLessThanOrEqual(160);
    }
  });
});
