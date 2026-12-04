import { MAX_PAGE_SIZE, type Paginated } from "@/lib/pagination";

// Hard stop for "load every row" loops (exports). 10,000 rows is far past
// anything the factory produces in a list today; hitting it means a
// runaway loop or an export that should be filtered first.
export const FETCH_ALL_MAX_ROWS = 10_000;

export class TooManyRowsError extends Error {
  constructor(maxRows: number) {
    super(
      `More than ${maxRows.toLocaleString()} rows to load. Narrow the filters and try again.`,
    );
    this.name = "TooManyRowsError";
  }
}

// Loads every page of a paginated endpoint and returns all rows in order.
// `fetchPage` gets the page to load (pageSize is always MAX_PAGE_SIZE, the
// server's cap) and must pass both through to the request. It stops at the
// last page the response's pagination meta reports, or on an empty page,
// and throws TooManyRowsError rather than silently truncating.
export async function FetchAllPages<T>(
  fetchPage: (page: {
    page: number;
    pageSize: number;
  }) => Promise<Paginated<T>>,
  maxRows: number = FETCH_ALL_MAX_ROWS,
): Promise<T[]> {
  const rows: T[] = [];
  for (let page = 1; ; page++) {
    const result = await fetchPage({ page, pageSize: MAX_PAGE_SIZE });
    if (result.pagination.total > maxRows) throw new TooManyRowsError(maxRows);
    rows.push(...result.data);
    if (rows.length > maxRows) throw new TooManyRowsError(maxRows);
    if (result.data.length === 0 || page >= result.pagination.totalPages) {
      return rows;
    }
  }
}
