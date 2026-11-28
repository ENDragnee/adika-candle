"use client";

import { useEffect, useRef } from "react";
import { type ToastT, useSonner } from "sonner";
import {
  NOTIFICATION_TYPES,
  type NotificationType,
  RecordEntry,
  useNotificationStore,
} from "../notification-store";

function TypeOf(toast: ToastT): NotificationType | null {
  if (toast.type === "loading") return null;
  return NOTIFICATION_TYPES.includes(toast.type as NotificationType)
    ? (toast.type as NotificationType)
    : "info";
}

function TextOf(value: ToastT["title"]): string | null {
  return typeof value === "string" ? value : null;
}

// Copies every toast into the user's notification center as it appears,
// whoever raised it (NotifyError, a hook's success toast, the session
// toast) — no call site changes, nothing per hook. A toast is recorded
// once per appearance: a repeat while it is still on screen updates
// nothing; the same id raised again later moves its entry to the top as
// unread.
export function useToastRecorder(userId: string, enabled: boolean) {
  const { toasts } = useSonner();
  const onScreen = useRef(new Set<string | number>());
  const update = useNotificationStore((state) => state.update);

  useEffect(() => {
    if (!enabled) return;
    const active = new Set(toasts.map((toast) => toast.id));
    for (const id of onScreen.current) {
      if (!active.has(id)) onScreen.current.delete(id);
    }
    for (const toast of toasts) {
      if (onScreen.current.has(toast.id)) continue;
      const type = TypeOf(toast);
      const title = TextOf(toast.title);
      if (!type || !title) continue;
      onScreen.current.add(toast.id);
      update(userId, (inbox) =>
        RecordEntry(inbox, {
          id: String(toast.id),
          type,
          title,
          description: TextOf(toast.description),
          at: Date.now(),
          read: false,
        }),
      );
    }
  }, [toasts, enabled, userId, update]);
}
