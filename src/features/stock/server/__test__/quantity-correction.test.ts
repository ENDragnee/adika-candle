import { beforeEach, describe, expect, it, vi } from "vitest";
import { Prisma } from "@/generated/prisma/client";

const D = (value: number | string) => new Prisma.Decimal(value);

interface Row {
  id: string;
  type: string;
  quantityKg: Prisma.Decimal;
  balanceAfterKg: Prisma.Decimal;
  createdAt: Date;
  originalQuantityKg: Prisma.Decimal | null;
  correctedAt?: Date | null;
  correctionReason?: string | null;
  note?: string | null;
  receivedAt?: Date | null;
  soldAt?: Date | null;
}
interface StockRow extends Row {
  productId: string;
}
interface MaterialRow extends Row {
  materialId: string;
  stockEntryId?: string | null;
}

// An in-memory ledger: just the calls the correction writers make.
// $transaction runs the callback on the same store (no rollback), so
// refusal tests only check the error.
const store = {
  stockBalance: new Map<string, Prisma.Decimal>(),
  materialBalance: new Map<string, Prisma.Decimal>(),
  stock: [] as StockRow[],
  material: [] as MaterialRow[],
};

type Increment = { balanceAfterKg: { increment: Prisma.Decimal } };

function ApplyUpdate<T extends Row>(row: T, data: Record<string, unknown>) {
  for (const [key, value] of Object.entries(data)) {
    if (value && typeof value === "object" && "increment" in value) {
      const current = row[key as keyof T] as Prisma.Decimal;
      (row as Record<string, unknown>)[key] = current.plus(
        (value as { increment: Prisma.Decimal }).increment,
      );
    } else {
      (row as Record<string, unknown>)[key] = value;
    }
  }
  return row;
}

const product = { id: "p1", name: "Marel", cartonSize: "NORMAL" as const };
const wax = { id: "wax", name: "Wax", kind: "GENERAL" as const };
const pkt = { id: "pkt", name: "Marel pkt", kind: "PACKET" as const };

const fake = {
  stockBalance: {
    upsert: vi.fn(
      async ({
        where,
        update,
      }: {
        where: { productId: string };
        update: { quantityKg: { increment: Prisma.Decimal } };
      }) => {
        const next = (store.stockBalance.get(where.productId) ?? D(0)).plus(
          update.quantityKg.increment,
        );
        store.stockBalance.set(where.productId, next);
        return { quantityKg: next };
      },
    ),
  },
  rawMaterialBalance: {
    upsert: vi.fn(
      async ({
        where,
        update,
      }: {
        where: { materialId: string };
        update: { quantityKg: { increment: Prisma.Decimal } };
      }) => {
        const next = (store.materialBalance.get(where.materialId) ?? D(0)).plus(
          update.quantityKg.increment,
        );
        store.materialBalance.set(where.materialId, next);
        return { quantityKg: next };
      },
    ),
  },
  rawMaterial: {
    findUniqueOrThrow: vi.fn(async ({ where }: { where: { id: string } }) =>
      [wax, pkt].find((material) => material.id === where.id),
    ),
  },
  stockLedgerEntry: {
    findUnique: vi.fn(async ({ where }: { where: { id: string } }) => {
      const row = store.stock.find((entry) => entry.id === where.id);
      if (!row) return null;
      return {
        ...row,
        product,
        waxEntries: store.material.filter(
          (entry) => entry.stockEntryId === row.id,
        ),
      };
    }),
    updateMany: vi.fn(
      async ({
        where,
        data,
      }: {
        where: { productId: string; createdAt: { gt: Date } };
        data: Increment;
      }) => {
        for (const row of store.stock) {
          if (
            row.productId === where.productId &&
            row.createdAt > where.createdAt.gt
          ) {
            ApplyUpdate(row, data);
          }
        }
      },
    ),
    update: vi.fn(
      async ({
        where,
        data,
      }: {
        where: { id: string };
        data: Record<string, unknown>;
      }) => {
        const row = store.stock.find((entry) => entry.id === where.id);
        if (!row) throw new Error("not found");
        return { ...ApplyUpdate(row, data), product };
      },
    ),
  },
  rawMaterialLedgerEntry: {
    findUnique: vi.fn(async ({ where }: { where: { id: string } }) => {
      const row = store.material.find((entry) => entry.id === where.id);
      if (!row) return null;
      return {
        ...row,
        material: [wax, pkt].find((m) => m.id === row.materialId),
      };
    }),
    updateMany: vi.fn(
      async ({
        where,
        data,
      }: {
        where: { materialId: string; createdAt: { gt: Date } };
        data: Increment;
      }) => {
        for (const row of store.material) {
          if (
            row.materialId === where.materialId &&
            row.createdAt > where.createdAt.gt
          ) {
            ApplyUpdate(row, data);
          }
        }
      },
    ),
    update: vi.fn(
      async ({
        where,
        data,
      }: {
        where: { id: string };
        data: Record<string, unknown>;
      }) => {
        const row = store.material.find((entry) => entry.id === where.id);
        if (!row) throw new Error("not found");
        return { ...ApplyUpdate(row, data), sale: null };
      },
    ),
  },
  $transaction: vi.fn(async (fn: (tx: unknown) => unknown) => fn(fake)),
};

vi.mock("@/lib/prisma", () => ({ prisma: fake }));
const assertOpen = vi.fn(async (_date: Date) => {});
vi.mock("@/features/system/server/period-lock", () => ({
  AssertEntryPeriodOpen: (date: Date) => assertOpen(date),
  ResolveReceivedAt: vi.fn(),
}));

// Imported after the mocks above, which close over the fake store.
const { CorrectMaterialReceipt } = await import(
  "@/features/raw-materials/server/material-movements"
);
const { DomainError } = await import("@/lib/server/domain-error");
const { CorrectStockQuantity } = await import("../stock-movements");

const T = (minute: number) => new Date(Date.UTC(2026, 11, 3, 8, minute));
const Kg = (cartons: number) => D(cartons * 7);

// Marel (7 kg/crt): accepted 50 crt by mistake (meant 5), then sold 2 crt.
// The 50 crt used 350 kg of wax from a 400 kg delivery.
function Seed() {
  store.stock = [
    {
      id: "accept",
      productId: "p1",
      type: "ACCEPT",
      quantityKg: Kg(50),
      balanceAfterKg: Kg(50),
      createdAt: T(1),
      originalQuantityKg: null,
    },
    {
      id: "sale",
      productId: "p1",
      type: "SALE",
      quantityKg: Kg(-2),
      balanceAfterKg: Kg(48),
      createdAt: T(2),
      originalQuantityKg: null,
    },
  ];
  store.stockBalance = new Map([["p1", Kg(48)]]);
  store.material = [
    {
      id: "delivery",
      materialId: "wax",
      type: "RECEIVED",
      quantityKg: D(400),
      balanceAfterKg: D(400),
      createdAt: T(0),
      originalQuantityKg: null,
    },
    {
      id: "wax-used",
      materialId: "wax",
      type: "CONSUMED",
      quantityKg: D(350),
      balanceAfterKg: D(50),
      createdAt: T(1),
      originalQuantityKg: null,
      stockEntryId: "accept",
    },
    {
      id: "pkt-delivery",
      materialId: "pkt",
      type: "RECEIVED",
      quantityKg: D(600),
      balanceAfterKg: D(600),
      createdAt: T(0),
      originalQuantityKg: null,
    },
    {
      id: "pkt-used",
      materialId: "pkt",
      type: "SALE_USE",
      quantityKg: D(60),
      balanceAfterKg: D(540),
      createdAt: T(2),
      originalQuantityKg: null,
    },
  ];
  store.materialBalance = new Map([
    ["wax", D(50)],
    ["pkt", D(540)],
  ]);
}

const correction = { reason: "Typed 50 instead of 5", correctedById: "u1" };

beforeEach(() => {
  Seed();
  assertOpen.mockReset();
  assertOpen.mockResolvedValue(undefined);
});

describe("CorrectStockQuantity", () => {
  it("fixes the entry, the balance, later balances and the wax it used", async () => {
    const { previousQuantityKg, entry } = await CorrectStockQuantity({
      productId: "p1",
      entryId: "accept",
      cartons: 5,
      ...correction,
    });

    expect(previousQuantityKg.toString()).toBe("350");
    expect(entry.quantityKg.toString()).toBe("35");
    expect(entry.balanceAfterKg.toString()).toBe("35");
    expect(entry.originalQuantityKg?.toString()).toBe("350");
    expect(entry.correctionReason).toBe(correction.reason);
    expect(store.stock[1].balanceAfterKg.toString()).toBe("21");
    expect(store.stockBalance.get("p1")?.toString()).toBe("21");

    const waxUsed = store.material.find((row) => row.id === "wax-used");
    expect(waxUsed?.quantityKg.toString()).toBe("35");
    expect(waxUsed?.balanceAfterKg.toString()).toBe("365");
    expect(waxUsed?.originalQuantityKg?.toString()).toBe("350");
    expect(waxUsed?.note).toBe("Made 5 crt of Marel");
    expect(store.materialBalance.get("wax")?.toString()).toBe("365");
    // Other materials are untouched.
    expect(store.materialBalance.get("pkt")?.toString()).toBe("540");
  });

  it("keeps the first figure entered across two corrections", async () => {
    await CorrectStockQuantity({
      productId: "p1",
      entryId: "accept",
      cartons: 6,
      ...correction,
    });
    const { entry } = await CorrectStockQuantity({
      productId: "p1",
      entryId: "accept",
      cartons: 5,
      ...correction,
    });
    expect(entry.originalQuantityKg?.toString()).toBe("350");
    expect(store.stockBalance.get("p1")?.toString()).toBe("21");
  });

  it("clears the mark when corrected back to the first figure", async () => {
    await CorrectStockQuantity({
      productId: "p1",
      entryId: "accept",
      cartons: 5,
      ...correction,
    });
    const { entry } = await CorrectStockQuantity({
      productId: "p1",
      entryId: "accept",
      cartons: 50,
      ...correction,
    });
    expect(entry.originalQuantityKg).toBeNull();
    expect(entry.correctionReason).toBeNull();
    const waxUsed = store.material.find((row) => row.id === "wax-used");
    expect(waxUsed?.originalQuantityKg).toBeNull();
    expect(store.stockBalance.get("p1")?.toString()).toBe("336");
    expect(store.materialBalance.get("wax")?.toString()).toBe("50");
  });

  it("refuses more cartons than the wax left can cover", async () => {
    // 50 kg of wax left: 60 crt needs 70 kg more.
    await expect(
      CorrectStockQuantity({
        productId: "p1",
        entryId: "accept",
        cartons: 60,
        ...correction,
      }),
    ).rejects.toMatchObject({ code: "INSUFFICIENT_WAX" });
  });

  it("refuses entries that aren't accepted stock", async () => {
    await expect(
      CorrectStockQuantity({
        productId: "p1",
        entryId: "sale",
        cartons: 1,
        ...correction,
      }),
    ).rejects.toMatchObject({ code: "NOT_A_RECEIPT" });
  });

  it("refuses an unchanged quantity", async () => {
    await expect(
      CorrectStockQuantity({
        productId: "p1",
        entryId: "accept",
        cartons: 50,
        ...correction,
      }),
    ).rejects.toMatchObject({ code: "NO_CHANGE" });
  });

  it("refuses entries in a closed period", async () => {
    assertOpen.mockRejectedValue(
      new DomainError("closed", 409, "PERIOD_LOCKED"),
    );
    await expect(
      CorrectStockQuantity({
        productId: "p1",
        entryId: "accept",
        cartons: 5,
        ...correction,
      }),
    ).rejects.toMatchObject({ code: "PERIOD_LOCKED" });
    expect(store.stockBalance.get("p1")?.toString()).toBe("336");
  });
});

describe("CorrectMaterialReceipt", () => {
  it("fixes the delivery and every balance after it", async () => {
    const { previousQuantity, entry } = await CorrectMaterialReceipt({
      materialId: "wax",
      entryId: "delivery",
      quantity: 450,
      ...correction,
    });
    expect(previousQuantity.toString()).toBe("400");
    expect(entry.quantityKg.toString()).toBe("450");
    expect(entry.balanceAfterKg.toString()).toBe("450");
    expect(entry.originalQuantityKg?.toString()).toBe("400");
    const waxUsed = store.material.find((row) => row.id === "wax-used");
    expect(waxUsed?.balanceAfterKg.toString()).toBe("100");
    expect(store.materialBalance.get("wax")?.toString()).toBe("100");
  });

  it("refuses lowering a delivery below what was already used", async () => {
    // 600 pkt received, 60 used: 40 would leave −20.
    await expect(
      CorrectMaterialReceipt({
        materialId: "pkt",
        entryId: "pkt-delivery",
        quantity: 40,
        ...correction,
      }),
    ).rejects.toMatchObject({ code: "MATERIAL_ALREADY_USED" });
  });

  it("counts packaging in whole pieces", async () => {
    await expect(
      CorrectMaterialReceipt({
        materialId: "pkt",
        entryId: "pkt-delivery",
        quantity: 59.5,
        ...correction,
      }),
    ).rejects.toMatchObject({ code: "WHOLE_NUMBER_REQUIRED" });
  });

  it("refuses entries that aren't deliveries", async () => {
    await expect(
      CorrectMaterialReceipt({
        materialId: "wax",
        entryId: "wax-used",
        quantity: 35,
        ...correction,
      }),
    ).rejects.toMatchObject({ code: "NOT_A_RECEIPT" });
  });
});
