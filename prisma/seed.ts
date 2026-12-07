import {
  DEFAULT_MATERIAL_ALERT_LEVEL,
  RAW_MATERIAL_KINDS,
} from "@/features/raw-materials/material-units";
import { MatchWaxToAccepts } from "@/features/stock/server/wax-link-backfill";
import { auth } from "@/lib/auth";
import { GenerateCode } from "@/lib/generate-code";
import {
  DefaultLowStockThresholdKg,
  DefaultPackagingName,
  DefaultPacketName,
  LegacyPacketName,
  type PackagingKind,
  SHARED_CARTON_NAMES,
} from "@/lib/packing";
import { prisma } from "@/lib/prisma";
import { ROLES } from "@/lib/redirector";

// Module -> permission names, matching docs/epics/*.md's permission tables.
// This is the full set of permissions the whole domain will eventually use
// — later epics reference these same names rather than inventing new ones.
const MODULE_PERMISSIONS: Record<string, string[]> = {
  analytics: ["analytics:read"],
  // Export menus (CSV/PDF) on every list and analytics tab. Not given to
  // the Inventory Manager: they take no data or metrics out of the app.
  data: ["data:export"],
  activity: ["activity:read"],
  // product:price — see prices and anything built from them (sale price
  // and total, money totals). product:cost — see costs and anything
  // derived from them (margin, profit). The Inventory Manager gets
  // neither: they accept and sell in crt, by quantity only (2026-12-07).
  product: ["product:read", "product:manage", "product:price", "product:cost"],
  category: ["category:manage"],
  stock: ["stock:read", "stock:accept", "stock:adjust"],
  // customer:balance — see what customers owe or have in credit and their
  // account history. Not given to the Inventory Manager (2026-12-07):
  // they record payments and on-account sales without seeing balances.
  customer: [
    "customer:read",
    "customer:create",
    "customer:manage",
    "customer:balance",
  ],
  loan: ["loan:record", "loan:manage"],
  sale: ["sale:create", "sale:read", "sale:void", "sale:restore"],
  user: ["user:manage"],
  role: ["role:manage"],
  session: ["session:manage"],
  system: ["system:manage"],
  "raw-material": [
    "raw-material:read",
    "raw-material:record",
    "raw-material:manage",
  ],
};

const INVENTORY_MANAGER_PERMISSIONS = [
  "stock:read",
  "stock:accept",
  // Needed to populate the product picker on "Accept Stock" (Epic 4) and,
  // inevitably, "Record Sale" (Epic 6) — Inventory Manager was never given
  // read access to the product catalog despite needing it for both flows.
  "product:read",
  "sale:create",
  "sale:read",
  "customer:read",
  // Add customers from the Record Sale dialog instead of selling to an
  // anonymous walk-in.
  "customer:create",
  "loan:record",
  // Epic 14: record raw materials received (use in production is automatic).
  "raw-material:read",
  "raw-material:record",
];

// Permissions for features that were removed. Deleted on seed so the
// Roles page doesn't list toggles that no longer do anything.
const OBSOLETE_PERMISSIONS = ["unit-conversion:manage"];
const OBSOLETE_MODULES = ["unit-conversion"];

async function seedModulesAndPermissions() {
  await prisma.permission.deleteMany({
    where: { name: { in: OBSOLETE_PERMISSIONS } },
  });
  await prisma.module.deleteMany({ where: { name: { in: OBSOLETE_MODULES } } });

  const allPermissionNames: string[] = [];

  for (const [moduleName, permissionNames] of Object.entries(
    MODULE_PERMISSIONS,
  )) {
    const module = await prisma.module.upsert({
      where: { name: moduleName },
      update: {},
      create: { name: moduleName },
    });

    for (const permissionName of permissionNames) {
      await prisma.permission.upsert({
        where: { name: permissionName },
        update: { moduleId: module.id },
        create: { name: permissionName, moduleId: module.id },
      });
      allPermissionNames.push(permissionName);
    }
  }

  return allPermissionNames;
}

// Permissions only the Admin holds (Epic 23). The Manager gets everything
// else; access containment (src/lib/server/access-containment.ts) keeps a
// Manager from granting these to anyone, themselves included.
const ADMIN_ONLY_PERMISSIONS = [
  "session:manage",
  // Epic 24: System page (lockout, maintenance, period lock, retention,
  // backup) and restoring voided sales.
  "system:manage",
  "sale:restore",
];

const ADMIN_DESCRIPTION =
  "Total control: everything the Manager does, plus seeing and ending anyone's sessions.";
const MANAGER_DESCRIPTION =
  "Runs the business: analytics, stock, sales, loans, pricing, users and roles.";

async function seedRoles(allPermissionNames: string[]) {
  const managerPermissions = allPermissionNames.filter(
    (name) => !ADMIN_ONLY_PERMISSIONS.includes(name),
  );

  for (const [name, description, permissions] of [
    [ROLES.ADMIN, ADMIN_DESCRIPTION, allPermissionNames],
    [ROLES.MANAGER, MANAGER_DESCRIPTION, managerPermissions],
  ] as const) {
    await prisma.role.upsert({
      where: { name },
      update: {
        description,
        permissions: { set: permissions.map((name) => ({ name })) },
      },
      create: {
        name,
        description,
        permissions: { connect: permissions.map((name) => ({ name })) },
      },
    });
  }

  await prisma.role.upsert({
    where: { name: ROLES.INVENTORY_MANAGER },
    update: {
      permissions: {
        set: INVENTORY_MANAGER_PERMISSIONS.map((name) => ({ name })),
      },
    },
    create: {
      name: ROLES.INVENTORY_MANAGER,
      description: "Accepts and sells stock, records loan activity.",
      permissions: {
        connect: INVENTORY_MANAGER_PERMISSIONS.map((name) => ({ name })),
      },
    },
  });
}

// ---------------------------------------------------------------------------
// Catalog reference data. Packing (cartons/packets/pieces) and kg per
// carton are fixed rules in src/lib/packing.ts, not data.
// ---------------------------------------------------------------------------

// Production inputs, tracked in kg. "Kir" is the candle yarn (wick).
// Packaging (cartons, packets) is seeded by seedPackaging.
const RAW_MATERIALS = ["Wax", "Kir (yarn)"];

const CANDLE_CATEGORY = "Candles";

// The factory's candle lines and their carton size (only Plus cartons are
// 8.5 kg, the rest 7 kg). No prices or costs are seeded — those are set
// per product by a Manager (pricing is variable over time).
const CANDLE_PRODUCTS: { name: string; cartonSize: "NORMAL" | "PLUS" }[] = [
  { name: "Marel", cartonSize: "NORMAL" },
  { name: "Color", cartonSize: "NORMAL" },
  { name: "Big", cartonSize: "NORMAL" },
  { name: "Medium", cartonSize: "NORMAL" },
  { name: "Small", cartonSize: "NORMAL" },
  { name: "Ashu", cartonSize: "NORMAL" },
  { name: "Plus", cartonSize: "PLUS" },
];

// The factory's standing customers (they can buy on account or pay in
// advance — see Customer/LoanAccount in schema.prisma).
const CUSTOMERS = ["Merkato", "Mekele", "Moges", "Gondor"];

// Every customer gets a LoanAccount at creation, same as
// POST /api/v1/customers (docs/DECISIONS.md, Epic 5). Customer.name isn't
// unique, so match case-insensitively to stay idempotent.
async function seedCustomers() {
  for (const name of CUSTOMERS) {
    const existing = await prisma.customer.findFirst({
      where: { name: { equals: name, mode: "insensitive" } },
    });
    if (existing) continue;
    await prisma.customer.create({
      data: { name, loanAccount: { create: {} } },
    });
  }
}

async function seedRawMaterials() {
  for (const name of RAW_MATERIALS) {
    await prisma.rawMaterial.upsert({
      where: { name },
      update: {},
      create: { name, lowStockThreshold: DEFAULT_MATERIAL_ALERT_LEVEL.GENERAL },
    });
  }
}

async function seedCandleCatalog() {
  const category = await prisma.category.upsert({
    where: { name: CANDLE_CATEGORY },
    update: {},
    create: {
      name: CANDLE_CATEGORY,
      description: "Finished candles sold by the factory.",
    },
  });

  for (const { name, cartonSize } of CANDLE_PRODUCTS) {
    // Product.name isn't unique (only sku is), so match on name within the
    // category to stay idempotent.
    const existing = await prisma.product.findFirst({
      where: { name, categoryId: category.id },
    });
    if (existing) {
      // Carton size was added after these products existed; their stored
      // kg already came from the matching carton weight, so correcting the
      // size here keeps the carton counts right.
      if (existing.cartonSize !== cartonSize) {
        await prisma.product.update({
          where: { id: existing.id },
          data: { cartonSize },
        });
      }
      continue;
    }

    const sku = GenerateCode();
    if (!sku) throw new Error(`Couldn't generate a SKU for ${name}`);
    await prisma.product.create({
      data: {
        name,
        sku,
        cartonSize,
        categoryId: category.id,
        lowStockThresholdKg: DefaultLowStockThresholdKg(cartonSize),
      },
    });
  }
}

// Packaging (docs/DECISIONS.md): a carton ("Marel crt") and a packet
// ("Marel pkt") of its own for every product made before they were
// tracked per product. New products get theirs when they are created.
// Also renames earlier packet names ("Marel packet") to the unit
// abbreviation, and retires the carton every product shared until
// 2026-11-30 ("crt"): deactivated, its ledger and balance kept.
async function seedPackaging() {
  const packed = await prisma.product.findMany({
    where: { packetMaterialId: { not: null } },
    include: { packetMaterial: true },
  });
  for (const product of packed) {
    const packet = product.packetMaterial;
    if (packet && packet.name === LegacyPacketName(product.name)) {
      await RenameMaterialIfFree(
        packet.id,
        packet.name,
        DefaultPacketName(product.name),
      );
    }
  }

  await BackfillOwnPackaging("PACKET");
  await BackfillOwnPackaging("CARTON");
  await RetireSharedCarton();
}

async function BackfillOwnPackaging(kind: PackagingKind) {
  const noun = kind === "CARTON" ? "crt" : "pkt";
  const unpacked = await prisma.product.findMany({
    where:
      kind === "CARTON"
        ? { cartonMaterialId: null }
        : { packetMaterialId: null },
    orderBy: { name: "asc" },
  });
  for (const product of unpacked) {
    const name = DefaultPackagingName(kind, product.name);
    const existing = await prisma.rawMaterial.findFirst({
      where: { name: { equals: name, mode: "insensitive" } },
    });
    if (existing && existing.kind !== kind) {
      console.warn(
        `Skipped a ${noun} for ${product.name}: "${existing.name}" is already a non-${noun} material. Set one from the product page.`,
      );
      continue;
    }
    const material =
      existing ??
      (await prisma.rawMaterial.create({
        data: {
          name,
          kind,
          lowStockThreshold: DEFAULT_MATERIAL_ALERT_LEVEL[kind],
        },
      }));
    await prisma.product.update({
      where: { id: product.id },
      data:
        kind === "CARTON"
          ? { cartonMaterialId: material.id }
          : { packetMaterialId: material.id },
    });
  }
}

// The old shared carton is left in place (its history stays readable)
// but switched off once no product ships in it, so nobody records
// deliveries against it. Its remaining balance is printed so the
// cartons can be counted into each product's own carton by hand.
async function RetireSharedCarton() {
  const shared = await prisma.rawMaterial.findMany({
    where: {
      kind: "CARTON",
      isActive: true,
      cartonProducts: { none: {} },
      OR: SHARED_CARTON_NAMES.map((name) => ({
        name: { equals: name, mode: "insensitive" as const },
      })),
    },
    include: { balance: true },
  });
  for (const carton of shared) {
    await prisma.rawMaterial.update({
      where: { id: carton.id },
      data: { isActive: false },
    });
    console.log(
      `Retired the shared crt "${carton.name}" (${carton.balance?.quantityKg ?? 0} crt on hand). Record each product's crt on its own crt material.`,
    );
  }
}

// Low-stock alert defaults (owner's call, 2026-11-28): 2 crt for every
// product, 10 kg for general materials (Wax, Kir), 20 crt for each
// carton, 60 pkt for each packet. Only fills levels that were never set,
// and only once — a marker row records the backfill, so a level someone
// clears afterwards ("no alert") isn't put back by the next seed. New
// products and materials get these defaults when they are created.
const ALERT_DEFAULTS_MARKER = "seed:low-stock-alert-defaults";

async function seedLowStockAlertDefaults() {
  const done = await prisma.systemSetting.findUnique({
    where: { key: ALERT_DEFAULTS_MARKER },
  });
  if (done) return;

  const products = await prisma.product.findMany({
    where: { lowStockThresholdKg: null },
    select: { id: true, cartonSize: true },
  });
  for (const product of products) {
    await prisma.product.update({
      where: { id: product.id },
      data: {
        lowStockThresholdKg: DefaultLowStockThresholdKg(product.cartonSize),
      },
    });
  }
  for (const kind of RAW_MATERIAL_KINDS) {
    await prisma.rawMaterial.updateMany({
      where: { kind, lowStockThreshold: null },
      data: { lowStockThreshold: DEFAULT_MATERIAL_ALERT_LEVEL[kind] },
    });
  }

  await prisma.systemSetting.create({
    data: {
      key: ALERT_DEFAULTS_MARKER,
      value: { appliedAt: new Date().toISOString() },
    },
  });
}

// Wax link backfill (2026-12-04): the wax an accept used points back at it
// (stockEntryId) only since 2026-12-02. Older pairs are matched once
// (MatchWaxToAccepts: note, user, kg, same moment) so correcting or
// re-dating an old accept moves its wax too. Ambiguous or unmatched rows
// stay unlinked; correcting those accepts says the wax wasn't corrected.
const WAX_LINK_MARKER = "seed:wax-stock-entry-links";

async function seedWaxLinks() {
  const done = await prisma.systemSetting.findUnique({
    where: { key: WAX_LINK_MARKER },
  });
  if (done) return;

  const waxEntries = await prisma.rawMaterialLedgerEntry.findMany({
    where: {
      type: "CONSUMED",
      stockEntryId: null,
      note: { startsWith: "Made " },
    },
    select: {
      id: true,
      note: true,
      createdById: true,
      quantityKg: true,
      createdAt: true,
    },
  });
  let linked = 0;
  let left = 0;
  if (waxEntries.length > 0) {
    const accepts = await prisma.stockLedgerEntry.findMany({
      where: { type: "ACCEPT", waxEntries: { none: {} } },
      select: {
        id: true,
        createdById: true,
        quantityKg: true,
        createdAt: true,
        product: { select: { name: true } },
      },
    });
    const match = MatchWaxToAccepts(
      accepts.map((accept) => ({
        ...accept,
        productName: accept.product.name,
      })),
      waxEntries,
    );
    for (const link of match.links) {
      await prisma.rawMaterialLedgerEntry.update({
        where: { id: link.waxEntryId },
        data: { stockEntryId: link.stockEntryId },
      });
    }
    linked = match.links.length;
    left = match.left;
  }
  console.log(
    `Linked ${linked} wax entries to the stock they made; ${left} left unlinked.`,
  );

  await prisma.systemSetting.create({
    data: {
      key: WAX_LINK_MARKER,
      value: { appliedAt: new Date().toISOString(), linked, left },
    },
  });
}

// Material names are unique; a rename that would clash is skipped with a
// warning rather than failing the seed.
async function RenameMaterialIfFree(id: string, from: string, to: string) {
  const taken = await prisma.rawMaterial.findFirst({
    where: { name: { equals: to, mode: "insensitive" }, id: { not: id } },
  });
  if (taken) {
    console.warn(`Kept "${from}": "${to}" is already another material.`);
    return;
  }
  await prisma.rawMaterial.update({ where: { id }, data: { name: to } });
}

async function ensureDevUser({
  email,
  username,
  password,
  name,
  roleName,
}: {
  email: string;
  username: string;
  password: string;
  name: string;
  roleName: string;
}) {
  let user = await prisma.user.findUnique({ where: { email } });

  if (!user) {
    const result = await auth.api.signUpEmail({
      body: { email, password, name, username },
    });
    user = await prisma.user.findUniqueOrThrow({
      where: { id: result.user.id },
    });
  }

  const role = await prisma.role.findUniqueOrThrow({
    where: { name: roleName },
  });

  await prisma.user.update({
    where: { id: user.id },
    data: { roleId: role.id },
  });
}

const DEV_PASSWORD = "ChangeMe123!";

function SeedAccount(
  prefix: "ADMIN" | "MANAGER" | "INVENTORY",
  defaults: { email: string; username: string; name: string; roleName: string },
) {
  const env = (key: string) => process.env[`SEED_${prefix}_${key}`];
  const password = env("PASSWORD");
  if (!password && process.env.NODE_ENV === "production") {
    throw new Error(
      `SEED_${prefix}_PASSWORD must be set when seeding outside development`,
    );
  }
  return {
    email: env("EMAIL") ?? defaults.email,
    username: env("USERNAME") ?? defaults.username,
    name: env("NAME") ?? defaults.name,
    password: password ?? DEV_PASSWORD,
    roleName: defaults.roleName,
  };
}

async function main() {
  const allPermissionNames = await seedModulesAndPermissions();
  await seedRoles(allPermissionNames);
  await seedRawMaterials();
  await seedCustomers();
  await seedCandleCatalog();
  await seedPackaging();
  await seedLowStockAlertDefaults();
  await seedWaxLinks();

  // One Admin, one Manager and one Inventory Manager account. The defaults
  // are dev credentials; set SEED_ADMIN_* / SEED_MANAGER_* /
  // SEED_INVENTORY_* to create real accounts. Outside development the
  // passwords must be provided — the seed refuses to create accounts with
  // the well-known dev password.
  await ensureDevUser(
    SeedAccount("ADMIN", {
      email: "admin@adika.local",
      username: "admin",
      name: "Administrator",
      roleName: ROLES.ADMIN,
    }),
  );

  await ensureDevUser(
    SeedAccount("MANAGER", {
      email: "manager@adika.local",
      username: "manager",
      name: "Manager",
      roleName: ROLES.MANAGER,
    }),
  );

  await ensureDevUser(
    SeedAccount("INVENTORY", {
      email: "inventory@adika.local",
      username: "inventory",
      name: "Inventory Manager",
      roleName: ROLES.INVENTORY_MANAGER,
    }),
  );

  console.log("Seed complete.");
}

main()
  .catch((err) => {
    console.error(err);
    process.exitCode = 1;
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
