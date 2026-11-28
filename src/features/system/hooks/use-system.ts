"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { Pluralize } from "@/lib/format";
import { Invalidate } from "@/lib/query-invalidation";
import { qk } from "@/lib/query-keys";
import {
  FetchLogPurgePreview,
  FetchSystemSettings,
  PurgeLogs,
  UpdateSystemSettings,
} from "../services/system.service";
import type { UpdateSystemSettingsInput } from "../validators/system.schema";

export function useSystemSettings() {
  return useQuery({
    queryKey: qk.system.settings,
    queryFn: FetchSystemSettings,
  });
}

export function useUpdateSystemSettings(
  successMessage = "Settings saved",
  onSaved?: () => void,
) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (input: UpdateSystemSettingsInput) =>
      UpdateSystemSettings(input),
    onSuccess: (settings) => {
      queryClient.setQueryData(qk.system.settings, settings);
      Invalidate(queryClient, "system");
      toast.success(successMessage);
      onSaved?.();
    },
    meta: { errorTitle: "Couldn't save settings" },
  });
}

export function useLogPurgePreview() {
  return useQuery({
    queryKey: qk.system.logPurge,
    queryFn: FetchLogPurgePreview,
  });
}

export function usePurgeLogs() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: PurgeLogs,
    onSuccess: ({ deleted }) => {
      Invalidate(queryClient, "system");
      toast.success(
        `Removed ${Pluralize(deleted, "old entry", "old entries")}`,
      );
    },
    meta: { errorTitle: "Couldn't purge the activity log" },
  });
}
