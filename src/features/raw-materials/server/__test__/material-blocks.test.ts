import { beforeEach, describe, expect, it, vi } from "vitest";
import { Prisma } from "@/generated/prisma/client";

vi.mock("@/lib/prisma", () => ({ prisma: {} }));

import { DomainError } from "@/lib/server/domain-error";
import {
  ConsumeWaxForProduction,
  ReversePackagingForSale,
  UsePackagingForSale,
} from "../material-movements";
import {
  DescribeShortage,
  type MaterialShortage,
  ShortageAfter,
} from "../material-shortage";

const D = (value: number) => new Prisma.Decimal(value);

type Kind = "GENERAL" | "CARTON" | "PACKET";
interface Material {
  id: string;
  name: string;
  kind: Kind;
}
interface LedgerRow {
  materialId: string;
  type: string;
  quantityKg: Prisma.Decimal;
  saleId?: string | null;
}

// Just enough of a Prisma transaction client for the material writers:
// balances apply increments like the real upsert, the ledger appends.
function FakeTx(materials: Material[], balances: Record<string, number>) {
  const balance = new Map(
    Object.entries(balances).map(([id, value]) => [id, D(value)]),
  );
  const ledger: LedgerRow[] = [];
  const ById = (id: string) => materials.find((material) => material.id === id);
  const tx = {
    rawMaterial: {
      findFirst: vi.fn(
        async ({ where }: { where: Record<string, unknown> }) => {
          if (where.kind) {
            return materials.find((m) => m.kind === where.kind) ?? null;
          }
          const name = (where.name as { equals: string }).equals.toLowerCase();
          return materials.find((m) => m.name.toLowerCase() === name) ?? null;
        },
      ),
      findUniqueOrThrow: vi.fn(async ({ where }: { where: { id: string } }) => {
        const material = ById(where.id);
        if (!material) throw new Error("not found");
        return material;
      }),
      create: vi.fn(),
      update: vi.fn(),
    },
    rawMaterialBalance: {
      upsert: vi.fn(
        async ({
          where,
          create,
          update,
        }: {
          where: { materialId: string };
          create: { quantityKg: Prisma.Decimal };
          update: { quantityKg: { increment: Prisma.Decimal } };
        }) => {
          const current = balance.get(where.materialId);
          const next = current
            ? current.plus(update.quantityKg.increment)
            : create.quantityKg;
          balance.set(where.materialId, next);
          return { quantityKg: next };
        },
      ),
    },
    rawMaterialLedgerEntry: {
      create: vi.fn(async ({ data }: { data: LedgerRow }) => {
        ledger.push(data);
        return data;
      }),
      findMany: vi.fn(
        async ({ where }: { where: { saleId: string; type: string } }) =>
          ledger.filter(
            (row) => row.saleId === where.saleId && row.type === where.type,
          ),
      ),
    },
  };
  return { tx: tx as unknown as Prisma.TransactionClient, balance, ledger };
}

const WAX: Material = { id: "wax", name: "Wax", kind: "GENERAL" };
const CARTON: Material = { id: "crt", name: "crt", kind: "CARTON" };
const PACKET: Material = { id: "pkt", name: "Marel pkt", kind: "PACKET" };

async function Rejection(promise: Promise<unknown>): Promise<DomainError> {
  try {
    await promise;
  } catch (error) {
    if (error instanceof DomainError) return error;
    throw error;
  }
  throw new Error("expected a DomainError");
}

describe("ShortageAfter", () => {
  it("is null while the balance still covers the use", () => {
    expect(ShortageAfter(WAX, D(14), D(0))).toBeNull();
    expect(ShortageAfter(WAX, D(14), D(6))).toBeNull();
  });

  it("reports what was on hand, needed and missing", () => {
    expect(ShortageAfter(PACKET, D(60), D(-20))).toEqual({
      materialId: "pkt",
      materialName: "Marel pkt",
      kind: "PACKET",
      needed: "60",
      available: "40",
      short: "20",
    });
  });

  it("counts an already negative balance as nothing to cover with", () => {
    const shortage = ShortageAfter(CARTON, D(1), D(-6));
    expect(shortage?.available).toBe("-5");
    expect(shortage?.short).toBe("6");
  });
});

describe("DescribeShortage", () => {
  it("names the material and the amounts in its unit", () => {
    const shortage: MaterialShortage = {
      materialId: "wax",
      materialName: "Wax",
      kind: "GENERAL",
      needed: "14",
      available: "10",
      short: "4",
    };
    expect(DescribeShortage(shortage)).toBe(
      "Wax: 10 kg on hand, 14 kg needed (4 kg short)",
    );
  });
});

describe("ConsumeWaxForProduction", () => {
  let input: Parameters<typeof ConsumeWaxForProduction>[1];
  beforeEach(() => {
    input = { quantityKg: D(14), note: "Made 2 crt", createdById: "u1" };
  });

  it("consumes the wax when the balance covers it, down to exactly zero", async () => {
    const { tx, balance, ledger } = FakeTx([WAX], { wax: 14 });
    await ConsumeWaxForProduction(tx, input);
    expect(balance.get("wax")?.toNumber()).toBe(0);
    expect(ledger).toHaveLength(1);
    expect(ledger[0].type).toBe("CONSUMED");
  });

  it("refuses with INSUFFICIENT_WAX and writes no ledger row", async () => {
    const { tx, ledger } = FakeTx([WAX], { wax: 10 });
    const error = await Rejection(ConsumeWaxForProduction(tx, input));
    expect(error.status).toBe(409);
    expect(error.code).toBe("INSUFFICIENT_WAX");
    expect(error.details.shortages).toEqual([
      {
        materialId: "wax",
        materialName: "Wax",
        kind: "GENERAL",
        needed: "14",
        available: "10",
        short: "4",
      },
    ]);
    expect(error.message).toContain("Wax: 10 kg on hand, 14 kg needed");
    expect(ledger).toHaveLength(0);
  });
});

describe("UsePackagingForSale", () => {
  const sale = {
    saleId: "s1",
    referenceCode: "R1",
    cartonMaterialId: "crt",
    packetMaterialId: "pkt",
    soldAt: new Date("2026-12-01T08:00:00Z"),
    createdById: "u1",
  };

  it("uses 1 crt + 30 pkt per whole carton when both are on hand", async () => {
    const { tx, balance, ledger } = FakeTx([CARTON, PACKET], {
      crt: 2,
      pkt: 60,
    });
    await UsePackagingForSale(tx, { ...sale, cartons: 2, packets: 60 });
    expect(balance.get("crt")?.toNumber()).toBe(0);
    expect(balance.get("pkt")?.toNumber()).toBe(0);
    expect(ledger.map((row) => row.type)).toEqual(["SALE_USE", "SALE_USE"]);
  });

  it("refuses with INSUFFICIENT_PACKAGING naming every short material", async () => {
    const { tx } = FakeTx([CARTON, PACKET], { crt: 1, pkt: 40 });
    const error = await Rejection(
      UsePackagingForSale(tx, { ...sale, cartons: 2, packets: 60 }),
    );
    expect(error.status).toBe(409);
    expect(error.code).toBe("INSUFFICIENT_PACKAGING");
    const shortages = error.details.shortages as MaterialShortage[];
    expect(shortages.map((s) => [s.materialName, s.short])).toEqual([
      ["crt", "1"],
      ["Marel pkt", "20"],
    ]);
  });

  it("only checks packets for a loose-packet sale", async () => {
    const { tx, balance } = FakeTx([CARTON, PACKET], { crt: 0, pkt: 5 });
    await UsePackagingForSale(tx, { ...sale, cartons: 0, packets: 5 });
    expect(balance.get("crt")?.toNumber()).toBe(0);
    expect(balance.get("pkt")?.toNumber()).toBe(0);
  });

  it("uses the product's own carton, and none when it has no carton", async () => {
    const OTHER: Material = { id: "crt2", name: "Color crt", kind: "CARTON" };
    const { tx, balance } = FakeTx([CARTON, OTHER, PACKET], {
      crt: 5,
      crt2: 5,
      pkt: 60,
    });
    await UsePackagingForSale(tx, {
      ...sale,
      cartonMaterialId: "crt2",
      cartons: 1,
      packets: 30,
    });
    expect(balance.get("crt")?.toNumber()).toBe(5);
    expect(balance.get("crt2")?.toNumber()).toBe(4);
    await UsePackagingForSale(tx, {
      ...sale,
      cartonMaterialId: null,
      cartons: 1,
      packets: 30,
    });
    expect(balance.get("crt2")?.toNumber()).toBe(4);
    expect(balance.get("pkt")?.toNumber()).toBe(0);
  });

  it("refuses when the material has no balance row yet", async () => {
    const { tx } = FakeTx([CARTON, PACKET], {});
    const error = await Rejection(
      UsePackagingForSale(tx, { ...sale, cartons: 0, packets: 1 }),
    );
    expect(error.code).toBe("INSUFFICIENT_PACKAGING");
  });
});

describe("ReversePackagingForSale", () => {
  const sale = {
    saleId: "s1",
    referenceCode: "R1",
    cartonMaterialId: "crt",
    packetMaterialId: "pkt",
    soldAt: new Date("2026-12-01T08:00:00Z"),
    createdById: "u1",
  };

  it("never refuses a void, which only gives packaging back", async () => {
    const { tx, balance } = FakeTx([CARTON, PACKET], { crt: 1, pkt: 30 });
    await UsePackagingForSale(tx, { ...sale, cartons: 1, packets: 30 });
    await ReversePackagingForSale(tx, {
      saleId: "s1",
      type: "SALE_VOID",
      note: "void",
      createdById: "u1",
    });
    expect(balance.get("crt")?.toNumber()).toBe(1);
    expect(balance.get("pkt")?.toNumber()).toBe(30);
  });

  it("refuses a restore the packaging on hand can't cover", async () => {
    const { tx, balance } = FakeTx([CARTON, PACKET], { crt: 1, pkt: 30 });
    await UsePackagingForSale(tx, { ...sale, cartons: 1, packets: 30 });
    await ReversePackagingForSale(tx, {
      saleId: "s1",
      type: "SALE_VOID",
      note: "void",
      createdById: "u1",
    });
    // Another sale uses the returned packets before the restore.
    balance.set("pkt", D(10));
    const error = await Rejection(
      ReversePackagingForSale(tx, {
        saleId: "s1",
        type: "SALE_RESTORE",
        note: "restore",
        createdById: "u1",
      }),
    );
    expect(error.code).toBe("INSUFFICIENT_PACKAGING");
    const shortages = error.details.shortages as MaterialShortage[];
    expect(shortages).toHaveLength(1);
    expect(shortages[0]).toMatchObject({ materialId: "pkt", short: "20" });
  });

  it("restores when the packaging is back on hand", async () => {
    const { tx, balance } = FakeTx([CARTON, PACKET], { crt: 1, pkt: 30 });
    await UsePackagingForSale(tx, { ...sale, cartons: 1, packets: 30 });
    await ReversePackagingForSale(tx, {
      saleId: "s1",
      type: "SALE_VOID",
      note: "void",
      createdById: "u1",
    });
    await ReversePackagingForSale(tx, {
      saleId: "s1",
      type: "SALE_RESTORE",
      note: "restore",
      createdById: "u1",
    });
    expect(balance.get("crt")?.toNumber()).toBe(0);
    expect(balance.get("pkt")?.toNumber()).toBe(0);
  });
});
