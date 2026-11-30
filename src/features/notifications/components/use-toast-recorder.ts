"use client";

import { useQueryClient } from "@tanstack/react-query";
import { useEffect, useRef } from "react";
import { type ToastT, useSonner } from "sonner";
import { qk } from "@/lib/query-keys";
import {
  MESSAGE_TYPES,
  type MessageType,
  ToastKey,
} from "../notification-keys";
import { RecordMessage } from "../services/notification.service";

function TypeOf(toast: ToastT): MessageType | null {
  if (toast.type === "loading") return null;
  return MESSAGE_TYPES.includes(toast.type as MessageType)
    ? (toast.type as MessageType)
    : "info";
}

function TextOf(value: ToastT["title"]): string | null {
  return typeof value === "string" ? value : null;
}

// Copies every toast into the user's notification table as it appears,
// whoever raised it (NotifyError, a hook's success toast, the session
// toast) — no call site changes, nothing per hook. A toast is recorded
// once per appearance: a repeat while it is still on screen records
// nothing; the same id raised again later moves its row to the top as
// unread (the server upserts by key).
//
// Not a useMutation: a failed recording must not toast, or a failure
// would record a failure would toast — it is dropped instead.
export function useToastRecorder() {
  const { toasts } = useSonner();
  const onScreen = useRef(new Set<string | number>());
  const queryClient = useQueryClient();

  useEffect(() => {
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
      RecordMessage({
        key: ToastKey(toast.id),
        type,
        title,
        description: TextOf(toast.description),
      })
        .then(() =>
          queryClient.invalidateQueries({ queryKey: qk.notifications.all }),
        )
        .catch(() => {});
    }
  }, [toasts, queryClient]);
}
