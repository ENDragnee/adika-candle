import { isAxiosError } from "axios";

// The one rule for where an error is shown (2026-11-28). QueryProvider
// applies it to every query and mutation; nothing else decides.
//
// Critical — the route's error page (error.tsx → ErrorState), or sign-in:
//   - SESSION: a 401 anywhere. One "session ended" toast, then sign-in
//     with ?next= — the page can't work without a session.
//   - PAGE: a query that has no data yet fails, unless it is marked
//     `meta: { critical: false }`. That covers the page's main data
//     failing with a 5xx, a network error, a 403 or a 404: there is
//     nothing to render. Also any render crash (React's own boundary).
// Non-critical — a sonner toast (and the notification center):
//   - TOAST: a mutation fails (validation, 4xx, 5xx); a background
//     refetch fails while data is on screen; a `critical: false` query
//     (the bell's stock alerts, pickers) fails on first load.
//   - INLINE: a mutation the caller shows itself (`meta.silentError`),
//     e.g. the Record Sale dialog's oversell prompt or a material
//     shortage. The caller toasts anything else.
// Retries follow the same split: 4xx never retries (the answer won't
// change), everything else retries twice before the rule above applies.

export type ErrorSurface = "SESSION" | "PAGE" | "TOAST" | "INLINE";

export function HttpStatusOf(error: unknown): number | null {
  return isAxiosError(error) ? (error.response?.status ?? null) : null;
}

export function IsClientError(error: unknown): boolean {
  const status = HttpStatusOf(error);
  return status !== null && status >= 400 && status < 500;
}

export function QueryErrorSurface(
  error: unknown,
  query: { hasData: boolean; critical?: boolean },
): ErrorSurface {
  if (HttpStatusOf(error) === 401) return "SESSION";
  if (!query.hasData && query.critical !== false) return "PAGE";
  return "TOAST";
}

export function MutationErrorSurface(
  error: unknown,
  mutation: { silentError?: boolean },
): ErrorSurface {
  if (HttpStatusOf(error) === 401) return "SESSION";
  if (mutation.silentError) return "INLINE";
  return "TOAST";
}

export const MAX_QUERY_RETRIES = 2;

export function ShouldRetryQuery(failureCount: number, error: unknown) {
  if (IsClientError(error)) return false;
  return failureCount < MAX_QUERY_RETRIES;
}
