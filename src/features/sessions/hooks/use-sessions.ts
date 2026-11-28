"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { Pluralize } from "@/lib/format";
import { Invalidate } from "@/lib/query-invalidation";
import { qk } from "@/lib/query-keys";
import {
  FetchSessionSummary,
  FetchSessions,
  RevokeSession,
  RevokeSessions,
} from "../services/session.service";
import type {
  RevokeSessionsInput,
  SessionQuery,
} from "../validators/session.schema";

export function useSessions(params: SessionQuery = {}) {
  return useQuery({
    queryKey: qk.sessions.list(params),
    queryFn: () => FetchSessions(params),
  });
}

export function useSessionSummary() {
  return useQuery({
    queryKey: qk.sessions.summary,
    queryFn: FetchSessionSummary,
    refetchInterval: 60_000,
  });
}

export function useRevokeSession() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (id: string) => RevokeSession(id),
    onSuccess: () => {
      Invalidate(queryClient, "session");
      toast.success("Signed out of that device");
    },
    meta: { errorTitle: "Couldn't end the session" },
  });
}

export function useRevokeSessions() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (input: RevokeSessionsInput) => RevokeSessions(input),
    onSuccess: ({ revoked }) => {
      Invalidate(queryClient, "session");
      toast.success(
        revoked === 0
          ? "No other sessions were open"
          : `Ended ${Pluralize(revoked, "session")}`,
      );
    },
    meta: { errorTitle: "Couldn't sign out" },
  });
}
