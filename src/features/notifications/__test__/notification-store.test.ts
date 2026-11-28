import { describe, expect, it } from "vitest";
import {
  AlertKey,
  ClearInbox,
  EMPTY_INBOX,
  type Inbox,
  MAX_ENTRIES,
  MarkAllRead,
  MarkEntryRead,
  type NotificationEntry,
  PruneAlertKeys,
  RecordEntry,
  UnreadCount,
} from "../notification-store";

function Entry(id: string, at = 0): NotificationEntry {
  return {
    id,
    type: "error",
    title: `Toast ${id}`,
    description: null,
    at,
    read: false,
  };
}

const LOW = AlertKey({ id: "material-wax", status: "LOW" });
const OUT = AlertKey({ id: "material-wax", status: "OUT_OF_STOCK" });

describe("notification inbox", () => {
  it("records newest first and replaces a repeat of the same toast id", () => {
    let inbox = RecordEntry(EMPTY_INBOX, Entry("a", 1));
    inbox = RecordEntry(inbox, Entry("b", 2));
    inbox = MarkEntryRead(inbox, "a");
    inbox = RecordEntry(inbox, Entry("a", 3));
    expect(inbox.entries.map((entry) => [entry.id, entry.read])).toEqual([
      ["a", false],
      ["b", false],
    ]);
  });

  it(`keeps at most ${MAX_ENTRIES} entries`, () => {
    let inbox: Inbox = EMPTY_INBOX;
    for (let i = 0; i < MAX_ENTRIES + 5; i++) {
      inbox = RecordEntry(inbox, Entry(String(i)));
    }
    expect(inbox.entries).toHaveLength(MAX_ENTRIES);
    expect(inbox.entries[0].id).toBe(String(MAX_ENTRIES + 4));
  });

  it("counts unread toasts and unread live alerts", () => {
    const inbox = RecordEntry(EMPTY_INBOX, Entry("a"));
    expect(UnreadCount(inbox, [LOW])).toBe(2);
    const read = MarkAllRead(inbox, [LOW]);
    expect(UnreadCount(read, [LOW])).toBe(0);
  });

  it("re-alerts when an alert gets worse", () => {
    const read = MarkAllRead(EMPTY_INBOX, [LOW]);
    expect(UnreadCount(read, [OUT])).toBe(1);
  });

  it("clears toasts and hides the current alerts", () => {
    const inbox = ClearInbox(RecordEntry(EMPTY_INBOX, Entry("a")), [LOW]);
    expect(inbox.entries).toEqual([]);
    expect(inbox.clearedAlerts).toEqual([LOW]);
    expect(UnreadCount(inbox, [LOW])).toBe(0);
  });

  it("forgets marks for alerts that are no longer live", () => {
    const cleared = ClearInbox(EMPTY_INBOX, [LOW]);
    const pruned = PruneAlertKeys(cleared, []);
    expect(pruned.readAlerts).toEqual([]);
    expect(pruned.clearedAlerts).toEqual([]);
    // Back to low later: it alerts again.
    expect(UnreadCount(pruned, [LOW])).toBe(1);
  });

  it("returns the same inbox when nothing needs pruning", () => {
    const inbox = MarkAllRead(EMPTY_INBOX, [LOW]);
    expect(PruneAlertKeys(inbox, [LOW])).toBe(inbox);
  });
});
