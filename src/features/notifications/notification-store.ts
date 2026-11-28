"use client";

import { create } from "zustand";
import { createJSONStorage, persist } from "zustand/middleware";

// The notification center's own state (2026-11-28): client-only, kept in
// localStorage per user — see docs/DECISIONS.md, "Notification center".
// It holds the toasts this browser showed and which stock alerts were
// read or cleared. The alerts themselves are never stored: they come from
// live balances (useStockAlerts) and only their keys are kept here.

export const NOTIFICATION_TYPES = [
  "success",
  "error",
  "warning",
  "info",
] as const;
export type NotificationType = (typeof NOTIFICATION_TYPES)[number];

export interface NotificationEntry {
  // The sonner toast id, so a repeat of the same failure (NotifyError
  // dedupes by id) replaces its entry instead of stacking.
  id: string;
  type: NotificationType;
  title: string;
  description: string | null;
  at: number;
  read: boolean;
}

export interface Inbox {
  entries: NotificationEntry[];
  // Alert keys (AlertKey) the user has seen or cleared.
  readAlerts: string[];
  clearedAlerts: string[];
}

export const MAX_ENTRIES = 50;

export const EMPTY_INBOX: Inbox = {
  entries: [],
  readAlerts: [],
  clearedAlerts: [],
};

// An alert is keyed by subject *and* status, so one that gets worse (Low
// → Out of stock) shows as unread again, even after it was cleared.
export function AlertKey(alert: { id: string; status: string }): string {
  return `${alert.id}:${alert.status}`;
}

export function RecordEntry(inbox: Inbox, entry: NotificationEntry): Inbox {
  const rest = inbox.entries.filter((existing) => existing.id !== entry.id);
  return { ...inbox, entries: [entry, ...rest].slice(0, MAX_ENTRIES) };
}

export function MarkAllRead(inbox: Inbox, alertKeys: string[]): Inbox {
  return {
    ...inbox,
    entries: inbox.entries.map((entry) => ({ ...entry, read: true })),
    readAlerts: [...new Set([...inbox.readAlerts, ...alertKeys])],
  };
}

export function MarkEntryRead(inbox: Inbox, id: string): Inbox {
  return {
    ...inbox,
    entries: inbox.entries.map((entry) =>
      entry.id === id ? { ...entry, read: true } : entry,
    ),
  };
}

// Empties the list: every toast goes, and the current alerts are hidden
// until their status changes.
export function ClearInbox(inbox: Inbox, alertKeys: string[]): Inbox {
  return {
    entries: [],
    readAlerts: [...new Set([...inbox.readAlerts, ...alertKeys])],
    clearedAlerts: [...new Set([...inbox.clearedAlerts, ...alertKeys])],
  };
}

// Forgets keys of alerts that are no longer live, so an item that
// recovers and later runs low again alerts again.
export function PruneAlertKeys(inbox: Inbox, liveKeys: string[]): Inbox {
  const live = new Set(liveKeys);
  const readAlerts = inbox.readAlerts.filter((key) => live.has(key));
  const clearedAlerts = inbox.clearedAlerts.filter((key) => live.has(key));
  if (
    readAlerts.length === inbox.readAlerts.length &&
    clearedAlerts.length === inbox.clearedAlerts.length
  ) {
    return inbox;
  }
  return { ...inbox, readAlerts, clearedAlerts };
}

export function UnreadCount(inbox: Inbox, alertKeys: string[]): number {
  const read = new Set([...inbox.readAlerts, ...inbox.clearedAlerts]);
  return (
    inbox.entries.filter((entry) => !entry.read).length +
    alertKeys.filter((key) => !read.has(key)).length
  );
}

interface NotificationState {
  inboxes: Record<string, Inbox>;
  update: (userId: string, change: (inbox: Inbox) => Inbox) => void;
}

export const useNotificationStore = create<NotificationState>()(
  persist(
    (set) => ({
      inboxes: {},
      update: (userId, change) =>
        set((state) => {
          const current = state.inboxes[userId] ?? EMPTY_INBOX;
          const next = change(current);
          if (next === current) return state;
          return { inboxes: { ...state.inboxes, [userId]: next } };
        }),
    }),
    {
      name: "adika-notifications",
      version: 1,
      storage: createJSONStorage(() => localStorage),
      partialize: (state) => ({ inboxes: state.inboxes }),
      // Rehydrated on mount (NotificationBell), so the server render and
      // the first client render agree on an empty inbox.
      skipHydration: true,
    },
  ),
);

export function useInbox(userId: string): Inbox {
  return useNotificationStore((state) => state.inboxes[userId] ?? EMPTY_INBOX);
}
