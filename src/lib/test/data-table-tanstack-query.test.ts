import { describe, expect, it, vi } from "vitest";

import type { DataResult } from "@/lib/data-table-types";

import {
  fromTanStackInfiniteQuery,
  fromTanStackQuery,
} from "@/lib/data-table-tanstack-query";

interface Task {
  id: string;
}

const page: DataResult<Task> = { rows: [{ id: "a" }], rowCount: 4 };

describe("fromTanStackQuery", () => {
  it.each([
    [{ isFetching: true, isError: false, data: undefined }, "loading"],
    [{ isFetching: true, isError: false, data: page }, "refreshing"],
    [{ isFetching: false, isError: true, data: undefined }, "error"],
    [{ isFetching: false, isError: true, data: page }, "error"],
    [{ isFetching: true, isError: true, data: page }, "refreshing"],
    [{ isFetching: false, isError: false, data: page }, "idle"],
  ] as const)("maps %o to %s", (state, status) => {
    expect(fromTanStackQuery(getQuery(state)).status).toBe(status);
  });

  it("keeps the cached rows when a refresh fails", () => {
    const error = new Error("Network down");
    const props = fromTanStackQuery(
      getQuery({ isFetching: false, isError: true, data: page, error }),
    );

    expect(props.data).toBe(page.rows);
    expect(props.rowCount).toBe(4);
    expect(props.error).toBe(error);
  });

  it("reports no error while a retry is in flight", () => {
    const props = fromTanStackQuery(
      getQuery({ isFetching: true, isError: true, data: page, error: "x" }),
    );

    expect(props.error).toBeUndefined();
  });

  it("refetches on retry", () => {
    const refetch = vi.fn();
    fromTanStackQuery(getQuery({ refetch })).onRetry();

    expect(refetch).toHaveBeenCalledOnce();
  });
});

describe("fromTanStackInfiniteQuery", () => {
  it("flattens the pages into the same array while they don't change", () => {
    const pages = [page, { rows: [{ id: "b" }], nextCursor: null }];
    const first = fromTanStackInfiniteQuery(getInfiniteQuery({ pages }));
    const second = fromTanStackInfiniteQuery(getInfiniteQuery({ pages }));

    expect(first.data.map((row) => row.id)).toEqual(["a", "b"]);
    expect(second.data).toBe(first.data);
    expect(first.rowCount).toBe(4);
  });

  it("doesn't dim the rows while the next page loads", () => {
    const props = fromTanStackInfiniteQuery(
      getInfiniteQuery({
        pages: [page],
        isFetching: true,
        isFetchingNextPage: true,
      }),
    );

    expect(props.status).toBe("idle");
    expect(props.loadMore?.status).toBe("loading");
  });

  it("reports a failed next page on Load more, not on the table", () => {
    const error = new Error("Network down");
    const props = fromTanStackInfiniteQuery(
      getInfiniteQuery({
        pages: [page],
        isError: true,
        isFetchNextPageError: true,
        error,
      }),
    );

    expect(props.status).toBe("idle");
    expect(props.error).toBeUndefined();
    expect(props.loadMore).toMatchObject({ status: "error", error });
  });

  it("fetches the next page and passes hasNextPage through", () => {
    const fetchNextPage = vi.fn();
    const props = fromTanStackInfiniteQuery(
      getInfiniteQuery({ pages: [page], hasNextPage: true, fetchNextPage }),
    );
    props.loadMore?.onLoadMore();

    expect(props.hasNextPage).toBe(true);
    expect(fetchNextPage).toHaveBeenCalledOnce();
  });
});

function getQuery(
  overrides: Partial<Parameters<typeof fromTanStackQuery<Task>>[0]>,
) {
  return {
    data: undefined,
    error: null,
    isError: false,
    isFetching: false,
    refetch: () => {},
    ...overrides,
  };
}

function getInfiniteQuery({
  pages,
  ...overrides
}: Partial<Parameters<typeof fromTanStackInfiniteQuery<Task>>[0]> & {
  pages: DataResult<Task>[];
}) {
  return {
    data: { pages },
    error: null,
    isError: false,
    isFetching: false,
    refetch: () => {},
    hasNextPage: false,
    isFetchingNextPage: false,
    isFetchNextPageError: false,
    fetchNextPage: () => {},
    ...overrides,
  };
}
