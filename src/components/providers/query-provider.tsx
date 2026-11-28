"use client";

import {
  MutationCache,
  QueryCache,
  QueryClient,
  QueryClientProvider,
} from "@tanstack/react-query";
import { useState } from "react";
import { toast } from "sonner";
import { ErrorDialog } from "@/components/feedback/error-dialog";
import { NotifyError } from "@/components/feedback/notify-error";
import {
  MutationErrorSurface,
  QueryErrorSurface,
  ShouldRetryQuery,
} from "@/lib/error-policy";
import { ApplyQueryDefaults } from "@/lib/query-defaults";

// Per-query/mutation knobs for the global error handling below.
declare module "@tanstack/react-query" {
  interface Register {
    queryMeta: {
      // Toast title when the query fails without taking the page down.
      errorTitle?: string;
      // false: not the page's main data (the bell's stock alerts, a
      // picker) — a failed first load toasts instead of showing the
      // route's error page. See src/lib/error-policy.ts.
      critical?: boolean;
    };
    mutationMeta: {
      // Toast title when the mutation fails, e.g. "Couldn't record sale".
      errorTitle?: string;
      // The caller shows the error itself (e.g. the oversell prompt).
      silentError?: boolean;
    };
  }
}

let redirectingToSignIn = false;

// An expired or revoked session (401) is handled once, globally: one
// toast, then back to sign-in with a return path — instead of every
// widget on the page failing on its own.
function HandleSessionExpired() {
  if (redirectingToSignIn) return;
  redirectingToSignIn = true;
  toast.error("Your session has ended", {
    id: "session-expired",
    description: "Please sign in again.",
  });
  const next = encodeURIComponent(
    window.location.pathname + window.location.search,
  );
  window.location.assign(`/auth/sign-in?next=${next}`);
}

// Central error handling (Epic 22). Before, each of ~27 mutation hooks
// hand-wrote its own error toast and failed queries left a skeleton up
// forever. Which failures take the page down and which only toast is
// decided in one place, src/lib/error-policy.ts:
// - Mutations: a toast titled by `meta.errorTitle` with a "Details" action
//   (error dialog with code + reference id), unless `meta.silentError`.
// - Queries: a first load that fails throws to the route's error page
//   (retry / go back) unless `meta.critical` is false; a failed
//   *background* refetch keeps the data on screen and only toasts.
// - 401 anywhere: one "session ended" toast and a redirect to sign-in.
// - Client errors (4xx) are never retried — retrying a 403 or 404 only
//   delays the message.
export function QueryProvider({ children }: { children: React.ReactNode }) {
  const [queryClient] = useState(() => {
    const client = new QueryClient({
      queryCache: new QueryCache({
        onError: (error, query) => {
          const surface = QueryErrorSurface(error, {
            hasData: query.state.data !== undefined,
            critical: query.meta?.critical,
          });
          if (surface === "SESSION") return HandleSessionExpired();
          if (surface === "TOAST") {
            NotifyError(
              error,
              query.meta?.errorTitle ?? "Couldn't refresh this page",
            );
          }
        },
      }),
      mutationCache: new MutationCache({
        onError: (error, _variables, _context, mutation) => {
          const surface = MutationErrorSurface(error, {
            silentError: mutation.meta?.silentError,
          });
          if (surface === "SESSION") return HandleSessionExpired();
          if (surface === "TOAST") {
            NotifyError(error, mutation.meta?.errorTitle ?? "That didn't work");
          }
        },
      }),
      defaultOptions: {
        queries: {
          staleTime: 30 * 1000,
          refetchOnWindowFocus: false,
          retry: ShouldRetryQuery,
          throwOnError: (error, query) =>
            QueryErrorSurface(error, {
              hasData: query.state.data !== undefined,
              critical: query.meta?.critical,
            }) === "PAGE",
          // Offline, a query pauses instead of failing — no error page
          // and no toast — and resumes on reconnect.
          networkMode: "online",
        },
        mutations: {
          // Offline, a mutation waits (isPaused) instead of failing.
          // Never "always" or retried: a retried POST could record a
          // sale twice.
          networkMode: "online",
          retry: 0,
        },
      },
    });
    // Freshness per data type: src/lib/query-defaults.ts.
    ApplyQueryDefaults(client);
    return client;
  });

  return (
    <QueryClientProvider client={queryClient}>
      {children}
      <ErrorDialog />
    </QueryClientProvider>
  );
}
