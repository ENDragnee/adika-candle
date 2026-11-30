// Row keys for the notification table (client-safe). A key is unique per
// user, so it decides when something is "the same notification" — see
// prisma/schema.prisma, model Notification.

export const MESSAGE_TYPES = ["success", "error", "warning", "info"] as const;
export type MessageType = (typeof MESSAGE_TYPES)[number];

export const TOAST_KEY_PREFIX = "toast:";

// An alert is keyed by subject *and* status, so one that gets worse (Low
// → Out of stock) is a new, unread notification, even after it was
// cleared.
export function AlertKey(alert: { id: string; status: string }): string {
  return `${alert.id}:${alert.status}`;
}

// A toast with its own id (NotifyError's `title:message`, the session
// toast) keeps it, so a repeat replaces its row. Sonner's numeric ids
// restart on every page load, so those get a fresh key each time.
export function ToastKey(id: string | number): string {
  return typeof id === "string"
    ? `${TOAST_KEY_PREFIX}${id}`
    : `${TOAST_KEY_PREFIX}${crypto.randomUUID()}`;
}
