"use client";

import {
  keepPreviousData,
  useMutation,
  useQuery,
  useQueryClient,
} from "@tanstack/react-query";
import { toast } from "sonner";
import type { PaginationParams } from "@/lib/pagination";
import { Invalidate } from "@/lib/query-invalidation";
import { qk } from "@/lib/query-keys";
import {
  CreateUser,
  FetchUsers,
  SetUserPassword,
  UnlockUser,
  UpdateUser,
} from "../services/user.service";
import type {
  CreateUserInput,
  SetUserPasswordInput,
  UpdateUserInput,
} from "../validators/user.schema";

export function useUsers(params: PaginationParams = {}) {
  return useQuery({
    queryKey: qk.users.list(params),
    queryFn: () => FetchUsers(params),
    placeholderData: keepPreviousData,
  });
}

export function useCreateUser() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (input: CreateUserInput) => CreateUser(input),
    onSuccess: () => {
      Invalidate(queryClient, "user");
      toast.success("User created");
    },
    meta: { errorTitle: "Couldn't create user" },
  });
}

export function useUpdateUser(id: string) {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (input: UpdateUserInput) => UpdateUser(id, input),
    onSuccess: () => {
      Invalidate(queryClient, "user");
      toast.success("User updated");
    },
    meta: { errorTitle: "Couldn't save user" },
  });
}

export function useUnlockUser(id: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: () => UnlockUser(id),
    onSuccess: () => {
      Invalidate(queryClient, "user");
      toast.success("Account unlocked");
    },
    meta: { errorTitle: "Couldn't unlock the account" },
  });
}

export function useSetUserPassword(id: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (input: SetUserPasswordInput) => SetUserPassword(id, input),
    onSuccess: () => {
      Invalidate(queryClient, "user");
      toast.success("Password updated");
    },
    meta: { errorTitle: "Couldn't set password" },
  });
}
