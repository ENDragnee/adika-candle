import { NextRequest } from "next/server";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { Prisma } from "@/generated/prisma/client";

// Server-side enforcement of customer:balance (2026-12-07): the Inventory
// Manager gets no customer balances, can't read account history, and
// records payments without the new balance coming back.

vi.mock("@/lib/activity/record-activity", () => ({
  RecordActivity: vi.fn(),
  RequestContext: () => ({ ipAddress: null, userAgent: null }),
}));

vi.mock("@/lib/activity/names", () => ({
  CustomerNameForAccount: vi.fn(async () => ({ id: "c1", name: "Merkato" })),
}));

let permissions: string[] = [];

vi.mock("@/lib/session", () => ({
  GetApiSession: vi.fn(async () => ({ user: { id: "u1", permissions } })),
  CheckPermission: vi.fn(async (name: string) => permissions.includes(name)),
  CheckAnyPermission: vi.fn(async (names: string[]) =>
    names.some((name) => permissions.includes(name)),
  ),
}));

vi.mock("@/lib/ledger-balance", () => ({
  ApplyLoanDelta: vi.fn(async () => new Prisma.Decimal(-300)),
}));

const NOW = new Date("2026-12-07T06:00:00Z");
const D = (value: number) => new Prisma.Decimal(value);
const customer = {
  id: "c1",
  name: "Merkato",
  phone: null,
  location: null,
  isActive: true,
  createdAt: NOW,
  updatedAt: NOW,
  loanAccount: { id: "a1", customerId: "c1", balance: D(1200) },
};
const transaction = {
  id: "t1",
  loanAccountId: "a1",
  type: "REPAYMENT_RECEIVED",
  amount: D(1500),
  balanceAfter: D(-300),
  note: null,
  saleId: null,
  createdById: "u1",
  createdAt: NOW,
};

const tx = { loanTransaction: { create: vi.fn(async () => transaction) } };
const prisma = {
  customer: {
    findMany: vi.fn(async () => [customer]),
    findUnique: vi.fn(async () => customer),
    count: vi.fn(async () => 1),
  },
  loanAccount: { findUnique: vi.fn(async () => customer.loanAccount) },
  loanTransaction: {
    findMany: vi.fn(async () => []),
    findUnique: vi.fn(async () => ({ balanceAfter: D(-300) })),
    count: vi.fn(async () => 0),
  },
  $transaction: vi.fn(async (fn: (client: typeof tx) => unknown) => fn(tx)),
};

vi.mock("@/lib/prisma", () => ({ prisma }));

const customersRoute = await import("../route");
const customerRoute = await import("../[id]/route");
const transactionsRoute = await import(
  "../../loans/[accountId]/transactions/route"
);

const INVENTORY_MANAGER = ["customer:read", "customer:create", "loan:record"];
const MANAGER = [
  "customer:read",
  "customer:manage",
  "customer:balance",
  "loan:manage",
];
const customerContext = { params: Promise.resolve({ id: "c1" }) };
const accountContext = { params: Promise.resolve({ accountId: "a1" }) };

function Get(url: string) {
  return new NextRequest(`http://localhost${url}`, { method: "GET" });
}

function PostPayment() {
  return new NextRequest("http://localhost/api/v1/loans/a1/transactions", {
    method: "POST",
    body: JSON.stringify({ type: "REPAYMENT_RECEIVED", amount: 1500 }),
  });
}

describe("customer balance access", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("lists customers with no balance for the Inventory Manager", async () => {
    permissions = INVENTORY_MANAGER;
    const response = await customersRoute.GET(
      Get("/api/v1/customers?sort=balance&dir=desc"),
      customerContext,
    );
    const body = await response.json();
    expect(response.status).toBe(200);
    expect(body.data[0].loanBalance).toBeNull();
    // Sorting by balance would leak it: falls back to name.
    expect(prisma.customer.findMany).toHaveBeenCalledWith(
      expect.objectContaining({ orderBy: [{ name: "desc" }] }),
    );
  });

  it("lists customers with their balance for the Manager", async () => {
    permissions = MANAGER;
    const response = await customersRoute.GET(
      Get("/api/v1/customers"),
      customerContext,
    );
    const body = await response.json();
    expect(body.data[0].loanBalance).toBe("1200");
  });

  it("returns one customer with no balance for the Inventory Manager", async () => {
    permissions = INVENTORY_MANAGER;
    const response = await customerRoute.GET(
      Get("/api/v1/customers/c1"),
      customerContext,
    );
    const body = await response.json();
    expect(body.name).toBe("Merkato");
    expect(body.loanBalance).toBeNull();
  });

  it("refuses the account history without customer:balance", async () => {
    permissions = INVENTORY_MANAGER;
    const response = await transactionsRoute.GET(
      Get("/api/v1/loans/a1/transactions"),
      accountContext,
    );
    expect(response.status).toBe(403);
  });

  it("records a payment for the Inventory Manager without returning the balance", async () => {
    permissions = INVENTORY_MANAGER;
    const response = await transactionsRoute.POST(
      PostPayment(),
      accountContext,
    );
    const body = await response.json();
    expect(response.status).toBe(200);
    expect(tx.loanTransaction.create).toHaveBeenCalled();
    expect(body.amount).toBe("1500");
    expect(body.balanceAfter).toBeNull();
    expect(body.change).toBeNull();
  });

  it("returns the new balance to the Manager", async () => {
    permissions = MANAGER;
    const response = await transactionsRoute.POST(
      PostPayment(),
      accountContext,
    );
    const body = await response.json();
    expect(body.balanceAfter).toBe("-300");
    expect(body.change).toBe("-1500");
  });
});
