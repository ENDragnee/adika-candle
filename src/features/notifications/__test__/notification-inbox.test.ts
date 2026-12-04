import { describe, expect, it, vi } from "vitest";

vi.mock("@/lib/prisma", () => ({ prisma: {} }));

import {
  AlertKey,
  CorrectionKey,
  CorrectionSubjectOf,
  ToastKey,
} from "../notification-keys";
import {
  BuildInbox,
  DiffAlertKeys,
  type NotificationRow,
} from "../server/notification-inbox";
import type { StockAlertDTO } from "../validators/stock-alert.schema";

function Alert(
  id: string,
  status: StockAlertDTO["status"],
  at: string | null,
): StockAlertDTO {
  return {
    id,
    subject: "MATERIAL",
    subjectId: id,
    name: id,
    status,
    materialKind: "GENERAL",
    quantity: "1",
    threshold: "10",
    at,
  };
}

function Row(
  id: string,
  kind: NotificationRow["kind"],
  key: string,
  createdAt: string,
  read = false,
): NotificationRow {
  return {
    id,
    kind,
    key,
    type: kind === "MESSAGE" ? "error" : null,
    title: kind === "MESSAGE" ? `Toast ${id}` : null,
    description: null,
    readAt: read ? new Date(createdAt) : null,
    createdAt: new Date(createdAt),
  };
}

describe("alert keys", () => {
  it("keys an alert by subject and status", () => {
    expect(AlertKey({ id: "material-wax", status: "LOW" })).toBe(
      "material-wax:LOW",
    );
  });

  it("keeps a toast's own string id and makes numeric ids unique", () => {
    expect(ToastKey("Couldn't save:Timeout")).toBe(
      "toast:Couldn't save:Timeout",
    );
    expect(ToastKey(1)).not.toBe(ToastKey(1));
  });
});

describe("DiffAlertKeys", () => {
  it("adds new alerts and removes ones no longer live", () => {
    expect(
      DiffAlertKeys(["wax:LOW", "kir:LOW"], ["wax:OUT_OF_STOCK", "kir:LOW"]),
    ).toEqual({ add: ["wax:OUT_OF_STOCK"], remove: ["wax:LOW"] });
  });

  it("writes nothing when nothing changed", () => {
    expect(DiffAlertKeys(["wax:LOW"], ["wax:LOW"])).toEqual({
      add: [],
      remove: [],
    });
  });
});

describe("BuildInbox", () => {
  const wax = Alert("material-wax", "LOW", "2026-11-30T10:00:00.000Z");
  const kir = Alert("material-kir", "OUT_OF_STOCK", null);

  it("lists alerts and messages latest first, never-moved alerts last", () => {
    const inbox = BuildInbox(
      [kir, wax],
      [
        Row("m1", "MESSAGE", "toast:a", "2026-11-30T11:00:00.000Z"),
        Row("a1", "STOCK_ALERT", AlertKey(wax), "2026-11-30T09:00:00.000Z"),
        Row("a2", "STOCK_ALERT", AlertKey(kir), "2026-11-30T09:00:00.000Z"),
        Row("m2", "MESSAGE", "toast:b", "2026-11-30T08:00:00.000Z"),
      ],
    );
    expect(inbox.items.map((item) => item.id)).toEqual([
      "m1",
      "a1",
      "m2",
      "a2",
    ]);
  });

  it("counts unread from the rows' read state", () => {
    const inbox = BuildInbox(
      [wax],
      [
        Row(
          "a1",
          "STOCK_ALERT",
          AlertKey(wax),
          "2026-11-30T09:00:00.000Z",
          true,
        ),
        Row("m1", "MESSAGE", "toast:a", "2026-11-30T11:00:00.000Z"),
      ],
    );
    expect(inbox.unread).toBe(1);
    expect(inbox.items.find((item) => item.id === "a1")?.read).toBe(true);
  });

  it("skips an alert row whose alert is no longer live", () => {
    const inbox = BuildInbox(
      [],
      [Row("a1", "STOCK_ALERT", AlertKey(wax), "2026-11-30T09:00:00.000Z")],
    );
    expect(inbox).toEqual({ items: [], unread: 0 });
  });

  it("keeps the alerts' urgency order on a time tie", () => {
    const low = Alert("material-a", "LOW", null);
    const out = Alert("material-b", "OUT_OF_STOCK", null);
    const inbox = BuildInbox(
      [out, low],
      [
        Row("low", "STOCK_ALERT", AlertKey(low), "2026-11-30T09:00:00.000Z"),
        Row("out", "STOCK_ALERT", AlertKey(out), "2026-11-30T09:00:00.000Z"),
      ],
    );
    expect(inbox.items.map((item) => item.id)).toEqual(["out", "low"]);
  });
});

describe("correction notices", () => {
  it("keys a notice by entry and reads back what it is about", () => {
    const key = CorrectionKey("MATERIAL", "wax", "entry1");
    expect(key).toBe("correction:MATERIAL:wax:entry1");
    expect(CorrectionSubjectOf(key)).toEqual({
      subject: "MATERIAL",
      subjectId: "wax",
    });
  });

  it("has no link for other keys", () => {
    expect(CorrectionSubjectOf("toast:Saved")).toBeNull();
    expect(CorrectionSubjectOf("correction:OTHER:x:y")).toBeNull();
    expect(CorrectionSubjectOf("correction:PRODUCT:")).toBeNull();
  });

  it("links a correction message in the inbox, not a toast", () => {
    const inbox = BuildInbox(
      [],
      [
        Row(
          "n1",
          "MESSAGE",
          "correction:PRODUCT:p1:e1",
          "2026-12-04T08:00:00Z",
        ),
        Row("n2", "MESSAGE", "toast:Saved", "2026-12-04T07:00:00Z"),
      ],
    );
    expect(
      inbox.items.map((item) => (item.kind === "MESSAGE" ? item.link : null)),
    ).toEqual([{ subject: "PRODUCT", subjectId: "p1" }, null]);
  });
});
