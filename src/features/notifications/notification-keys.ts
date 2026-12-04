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

// A correction notice (2026-12-04): one per corrected entry, so a second
// correction of the same entry replaces the first and comes back unread.
// The key carries what was corrected, so the bell can link to it.
export const CORRECTION_KEY_PREFIX = "correction:";

export type CorrectionSubject = "PRODUCT" | "MATERIAL";

export function CorrectionKey(
  subject: CorrectionSubject,
  subjectId: string,
  entryId: string,
): string {
  return `${CORRECTION_KEY_PREFIX}${subject}:${subjectId}:${entryId}`;
}

// What a correction notice links to; null for any other key.
export function CorrectionSubjectOf(
  key: string,
): { subject: CorrectionSubject; subjectId: string } | null {
  if (!key.startsWith(CORRECTION_KEY_PREFIX)) return null;
  const [subject, subjectId] = key
    .slice(CORRECTION_KEY_PREFIX.length)
    .split(":");
  if ((subject !== "PRODUCT" && subject !== "MATERIAL") || !subjectId) {
    return null;
  }
  return { subject, subjectId };
}
