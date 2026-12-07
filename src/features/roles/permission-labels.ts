import {
  ArchiveIcon,
  ChartLineUpIcon,
  ClockCounterClockwiseIcon,
  DevicesIcon,
  DownloadSimpleIcon,
  FlaskIcon,
  GearSixIcon,
  HandCoinsIcon,
  type Icon,
  PackageIcon,
  ReceiptIcon,
  ShieldCheckIcon,
  ShieldStarIcon,
  TagIcon,
  UserGearIcon,
  UsersIcon,
} from "@phosphor-icons/react";

// Translates the raw `module`/`permission` names this app's RBAC is built
// on (e.g. "raw-material:record") into the plain-language label + one-line
// description a non-technical Manager actually reads on /manager/roles —
// those identifiers are a fine key for the database and the API, but
// meaningless shown verbatim to someone who isn't the person who wrote
// this code. A missing entry falls back to the raw name (see
// `DescribePermission`/`DescribeModule` below) rather than throwing, so a
// newly seeded permission/module never breaks this page — it just shows
// unprettified until someone adds a line here.
export interface ModuleLabel {
  label: string;
  icon: Icon;
}

export const MODULE_LABELS: Record<string, ModuleLabel> = {
  analytics: { label: "Analytics", icon: ChartLineUpIcon },
  data: { label: "Data export", icon: DownloadSimpleIcon },
  activity: { label: "Activity log", icon: ClockCounterClockwiseIcon },
  product: { label: "Products", icon: PackageIcon },
  category: { label: "Categories", icon: TagIcon },
  stock: { label: "Stock", icon: ArchiveIcon },
  customer: { label: "Customers", icon: UsersIcon },
  loan: { label: "Loans", icon: HandCoinsIcon },
  sale: { label: "Sales", icon: ReceiptIcon },
  user: { label: "Users", icon: UserGearIcon },
  role: { label: "Roles", icon: ShieldCheckIcon },
  session: { label: "Sessions", icon: DevicesIcon },
  system: { label: "System", icon: ShieldStarIcon },
  "raw-material": { label: "Raw materials", icon: FlaskIcon },
};

export interface PermissionLabel {
  label: string;
  description: string;
}

export const PERMISSION_LABELS: Record<string, PermissionLabel> = {
  "data:export": {
    label: "Export data",
    description: "Download any list, ledger or analytics report as CSV or PDF.",
  },
  "analytics:read": {
    label: "View analytics",
    description:
      "See production, profitability, stock health, and best-seller reports.",
  },
  "activity:read": {
    label: "View activity log",
    description:
      "See everything anyone has changed in the system, and every sign-in.",
  },
  "stock:adjust": {
    label: "Correct stock counts",
    description:
      "Record a physical stock count that corrects a product's or raw material's balance.",
  },
  "sale:void": {
    label: "Void sales",
    description:
      "Cancel a mistaken sale. Its stock and any customer balance change are reversed; the record is kept.",
  },
  "product:read": {
    label: "View products",
    description: "See the product catalog.",
  },
  "product:price": {
    label: "View prices",
    description:
      "See what each product sells for, and the price and total of every sale.",
  },
  "product:cost": {
    label: "View costs",
    description:
      "See what each product costs to make, and the margin and profit on sales.",
  },
  "product:manage": {
    label: "Manage products",
    description:
      "Add and edit products, and set new prices (with View prices) and costs (with View costs).",
  },
  "category:manage": {
    label: "Manage categories",
    description: "Add, edit, and organize product categories.",
  },
  "stock:read": {
    label: "View stock",
    description: "See current stock balances and the accept/sell history.",
  },
  "stock:accept": {
    label: "Accept stock",
    description: "Record newly received stock.",
  },
  "customer:read": {
    label: "View customers",
    description: "See the customer list and their purchases.",
  },
  "customer:balance": {
    label: "View balances",
    description:
      "See what each customer owes or has in credit, and their account history.",
  },
  "customer:create": {
    label: "Add customers",
    description: "Add a new customer, e.g. while recording a sale.",
  },
  "customer:manage": {
    label: "Manage customers",
    description: "Add, edit and deactivate customers.",
  },
  "loan:record": {
    label: "Record loan repayments",
    description:
      "Record a payment or advance from a customer (balances need View balances).",
  },
  "loan:manage": {
    label: "Manage loans",
    description:
      "Make manual loan balance corrections and oversee every customer's account.",
  },
  "sale:create": {
    label: "Record sales",
    description: "Record a new sale, paid in cash or put on loan.",
  },
  "sale:read": {
    label: "View sales",
    description: "See the sales history.",
  },
  "system:manage": {
    label: "Control the system",
    description:
      "Sign-in lockout, maintenance mode, closing past periods, log retention and backups. Admin only by default.",
  },
  "sale:restore": {
    label: "Restore voided sales",
    description:
      "Bring back a sale that was voided by mistake; its stock and customer balance effects are re-applied. Admin only by default.",
  },
  "session:manage": {
    label: "Manage sessions",
    description:
      "See who is signed in on which device, and sign anyone out. Admin only by default.",
  },
  "user:manage": {
    label: "Manage users",
    description: "Create staff accounts and assign them a role.",
  },
  "role:manage": {
    label: "Manage roles",
    description:
      "Change what each role is allowed to do — the page you're on right now.",
  },
  "raw-material:read": {
    label: "View raw materials",
    description: "See the raw material catalog and current balances.",
  },
  "raw-material:record": {
    label: "Receive raw materials",
    description: "Log raw materials arriving. Use in production is automatic.",
  },
  "raw-material:manage": {
    label: "Manage raw materials",
    description: "Add and edit the raw material catalog.",
  },
};

export function DescribeModule(moduleName: string): ModuleLabel {
  return MODULE_LABELS[moduleName] ?? { label: moduleName, icon: GearSixIcon };
}

export function DescribePermission(permissionName: string): PermissionLabel {
  return (
    PERMISSION_LABELS[permissionName] ?? {
      label: permissionName,
      description: "",
    }
  );
}

// "MANAGER" -> "Manager", "INVENTORY_MANAGER" -> "Inventory Manager" — role
// names are plain uppercase-snake identifiers (see prisma/seed.ts's
// ROLES constant), not meant to be read as-is.
export { HumanizeRoleName } from "@/lib/roles";
