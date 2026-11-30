"use client";

import { useCallback, useState } from "react";
import { DEFAULT_SORT, type SortDirection } from "@/lib/list-query";
import { usePagination } from "@/lib/use-pagination";

// State for a server-paginated, searchable, sortable list (Epic 21):
// page + search + sort, where changing the search or sort goes back to
// page 1. Spread `params` into the list's query hook; hand `sort` to
// DataTable and `setSearch` to ListSearch.
//
// When the default is DEFAULT_SORT (an order no column header stands
// for, like the owner's product order), a header cycles asc → desc →
// back to the default, and `ResetSort` returns to it directly.
export function useListParams<K extends string>(defaultSort: K) {
  const pager = usePagination();
  const { page, setPage } = pager;
  const [search, setSearchState] = useState<string | undefined>(undefined);
  const [sortKey, setSortKey] = useState<K>(defaultSort);
  const [dir, setDir] = useState<SortDirection>("asc");

  const setSearch = useCallback(
    (value: string | undefined) => {
      setSearchState(value);
      setPage(1);
    },
    [setPage],
  );

  // Sets the sort as given (no header cycling) — for SortSelect.
  const SetSort = useCallback(
    (key: K, nextDir: SortDirection) => {
      setSortKey(key);
      setDir(nextDir);
      setPage(1);
    },
    [setPage],
  );

  const ResetSort = useCallback(
    () => SetSort(defaultSort, "asc"),
    [defaultSort, SetSort],
  );

  return {
    page,
    setPage,
    setSearch,
    Bind: pager.Bind,
    params: { ...pager.params, search, sort: sortKey, dir },
    sortKey,
    dir,
    SetSort,
    ResetSort,
    sort: {
      key: sortKey as string,
      dir,
      onChange: (key: string, nextDir: SortDirection) => {
        const cyclesBack =
          defaultSort === DEFAULT_SORT &&
          key === sortKey &&
          dir === "desc" &&
          nextDir === "asc";
        if (cyclesBack) {
          ResetSort();
          return;
        }
        setSortKey(key as K);
        setDir(nextDir);
        setPage(1);
      },
    },
  };
}
