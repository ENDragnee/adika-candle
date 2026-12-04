import { describe, expect, it, vi } from "vitest";
import { FetchAllPages, TooManyRowsError } from "@/lib/fetch-all-pages";
import { MAX_PAGE_SIZE, type Paginated } from "@/lib/pagination";

// A fake paginated endpoint over `total` numbered rows.
function FakeEndpoint(total: number) {
  return vi.fn(
    async ({
      page,
      pageSize,
    }: {
      page: number;
      pageSize: number;
    }): Promise<Paginated<number>> => {
      const start = (page - 1) * pageSize;
      const end = Math.min(start + pageSize, total);
      return {
        data: Array.from({ length: Math.max(0, end - start) }, (_, i) => {
          return start + i;
        }),
        pagination: {
          page,
          pageSize,
          total,
          totalPages: Math.max(1, Math.ceil(total / pageSize)),
        },
      };
    },
  );
}

describe("FetchAllPages", () => {
  it("loads every page past MAX_PAGE_SIZE, in order", async () => {
    const fetchPage = FakeEndpoint(250);
    const rows = await FetchAllPages(fetchPage);
    expect(rows).toHaveLength(250);
    expect(rows).toEqual(Array.from({ length: 250 }, (_, i) => i));
    expect(fetchPage).toHaveBeenCalledTimes(3);
    expect(fetchPage.mock.calls.map(([arg]) => arg)).toEqual([
      { page: 1, pageSize: MAX_PAGE_SIZE },
      { page: 2, pageSize: MAX_PAGE_SIZE },
      { page: 3, pageSize: MAX_PAGE_SIZE },
    ]);
  });

  it("makes one request when everything fits on a page", async () => {
    const fetchPage = FakeEndpoint(100);
    expect(await FetchAllPages(fetchPage)).toHaveLength(100);
    expect(fetchPage).toHaveBeenCalledTimes(1);
  });

  it("returns no rows for an empty list", async () => {
    const fetchPage = FakeEndpoint(0);
    expect(await FetchAllPages(fetchPage)).toEqual([]);
    expect(fetchPage).toHaveBeenCalledTimes(1);
  });

  it("stops on an empty page even if the meta claims more", async () => {
    const fetchPage = vi.fn(
      async (): Promise<Paginated<number>> => ({
        data: [],
        pagination: { page: 1, pageSize: 100, total: 500, totalPages: 5 },
      }),
    );
    expect(await FetchAllPages(fetchPage)).toEqual([]);
    expect(fetchPage).toHaveBeenCalledTimes(1);
  });

  it("refuses up front when the total is over the cap", async () => {
    const fetchPage = FakeEndpoint(1_000);
    await expect(FetchAllPages(fetchPage, 500)).rejects.toBeInstanceOf(
      TooManyRowsError,
    );
    expect(fetchPage).toHaveBeenCalledTimes(1);
  });

  it("stops a runaway loop whose meta never ends", async () => {
    const fetchPage = vi.fn(
      async ({ page }: { page: number }): Promise<Paginated<number>> => ({
        data: Array.from({ length: MAX_PAGE_SIZE }, () => page),
        pagination: { page, pageSize: 100, total: 0, totalPages: 1e9 },
      }),
    );
    await expect(FetchAllPages(fetchPage, 300)).rejects.toBeInstanceOf(
      TooManyRowsError,
    );
    expect(fetchPage).toHaveBeenCalledTimes(4);
  });

  it("passes fetch errors through", async () => {
    const fetchPage = vi.fn(async () => {
      throw new Error("boom");
    });
    await expect(FetchAllPages(fetchPage)).rejects.toThrow("boom");
  });
});
