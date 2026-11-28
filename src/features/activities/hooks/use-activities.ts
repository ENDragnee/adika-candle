"use client";

import {
  keepPreviousData,
  useInfiniteQuery,
  useQuery,
} from "@tanstack/react-query";
import { qk } from "@/lib/query-keys";
import {
  FetchActivities,
  FetchActivityFacets,
} from "../services/activity.service";
import type { ActivityQuery } from "../validators/activity.schema";

type Filters = Omit<ActivityQuery, "cursor" | "limit">;

// Cursor-paginated (Epic 22): each page asks for the rows after the
// previous page's last one, so new activity arriving at the top never
// shifts or duplicates what's already loaded.
export function useActivities(filters: Filters) {
  return useInfiniteQuery({
    queryKey: qk.activities.list(filters),
    queryFn: ({ pageParam }) =>
      FetchActivities({ ...filters, cursor: pageParam, limit: 30 }),
    initialPageParam: undefined as string | undefined,
    getNextPageParam: (lastPage) => lastPage.nextCursor ?? undefined,
    // Keep the loaded rows while a new filter loads.
    placeholderData: keepPreviousData,
    meta: { errorTitle: "Couldn't load more activity" },
  });
}

export function useActivityFacets() {
  return useQuery({
    queryKey: qk.activities.facets,
    queryFn: FetchActivityFacets,
    staleTime: 5 * 60 * 1000,
  });
}
