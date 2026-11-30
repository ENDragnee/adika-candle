"use client";

import {
  type QueryClient,
  useMutation,
  useQuery,
  useQueryClient,
} from "@tanstack/react-query";
import { qk } from "@/lib/query-keys";
import {
  ClearNotifications,
  FetchInbox,
  MarkNotificationsRead,
} from "../services/notification.service";
import type { InboxDTO } from "../validators/notification.schema";

// The bell's inbox (qk.notifications.inbox). Every stock, material and
// product mutation invalidates it (query-invalidation.ts), and it polls
// every minute while the tab is visible (query-defaults.ts). The bell is
// on every page, so it is never the page's main data: a failure toasts
// instead of taking the page down.
export function useInbox() {
  return useQuery({
    queryKey: qk.notifications.inbox,
    queryFn: FetchInbox,
    meta: { critical: false, errorTitle: "Couldn't load notifications" },
  });
}

// Read and clear update the bell at once, then confirm with the server;
// a failure rolls the bell back and toasts.
function Optimistic(
  queryClient: QueryClient,
  change: (inbox: InboxDTO, ids: Set<string>) => InboxDTO["items"],
) {
  return {
    onMutate: async (ids: string[]) => {
      await queryClient.cancelQueries({ queryKey: qk.notifications.inbox });
      const previous = queryClient.getQueryData<InboxDTO>(
        qk.notifications.inbox,
      );
      if (previous) {
        const items = change(previous, new Set(ids));
        queryClient.setQueryData<InboxDTO>(qk.notifications.inbox, {
          items,
          unread: items.filter((item) => !item.read).length,
        });
      }
      return { previous };
    },
    onError: (
      _error: unknown,
      _ids: string[],
      context?: { previous?: InboxDTO },
    ) => {
      if (context?.previous) {
        queryClient.setQueryData(qk.notifications.inbox, context.previous);
      }
    },
    onSettled: () =>
      queryClient.invalidateQueries({ queryKey: qk.notifications.all }),
  };
}

export function useMarkNotificationsRead() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: MarkNotificationsRead,
    meta: { errorTitle: "Couldn't mark notifications read" },
    ...Optimistic(queryClient, (inbox, ids) =>
      inbox.items.map((item) =>
        ids.has(item.id) ? { ...item, read: true } : item,
      ),
    ),
  });
}

export function useClearNotifications() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ClearNotifications,
    meta: { errorTitle: "Couldn't clear notifications" },
    ...Optimistic(queryClient, (inbox, ids) =>
      inbox.items.filter((item) => !ids.has(item.id)),
    ),
  });
}
