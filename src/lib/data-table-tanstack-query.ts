import { EMPTY_ARRAY } from "@base-ui/utils/empty";

import type {
  DataLoadMore,
  DataResult,
  DataStatus,
  DataTableAsyncProps,
} from "@/lib/data-table-types";

interface QueryResultLike<TResult> {
  data: TResult | undefined;
  error: unknown;
  isError: boolean;
  isFetching: boolean;
  refetch: () => unknown;
}

interface InfiniteQueryResultLike<TResult> extends QueryResultLike<{
  pages: TResult[];
}> {
  hasNextPage: boolean;
  isFetchingNextPage: boolean;
  isFetchNextPageError: boolean;
  fetchNextPage: () => unknown;
}

export function fromTanStackQuery<TData>(
  query: QueryResultLike<DataResult<TData>>,
): DataTableAsyncProps<TData> {
  const status = getStatus(query.isFetching, query.isError, query.data);

  return {
    data: query.data?.rows ?? EMPTY_ARRAY,
    rowCount: query.data?.rowCount,
    status,
    error: status === "error" ? query.error : undefined,
    onRetry: () => void query.refetch(),
  };
}

export function fromTanStackInfiniteQuery<TData>(
  query: InfiniteQueryResultLike<DataResult<TData>>,
): DataTableAsyncProps<TData> {
  const pages = query.data?.pages;
  const status = getStatus(
    query.isFetching && !query.isFetchingNextPage,
    query.isError && !query.isFetchNextPageError,
    query.data,
  );
  const loadMore: DataLoadMore = {
    status: query.isFetchingNextPage
      ? "loading"
      : query.isFetchNextPageError
        ? "error"
        : "idle",
    error: query.isFetchNextPageError ? query.error : undefined,
    onLoadMore: () => void query.fetchNextPage(),
  };

  return {
    data: pages ? getPageRows(pages) : EMPTY_ARRAY,
    rowCount: pages?.find((page) => page.rowCount !== undefined)?.rowCount,
    hasNextPage: query.hasNextPage,
    status,
    error: status === "error" ? query.error : undefined,
    onRetry: () => void query.refetch(),
    loadMore,
  };
}

function getStatus(
  isFetching: boolean,
  isError: boolean,
  data: unknown,
): DataStatus {
  if (isFetching) return data === undefined ? "loading" : "refreshing";
  return isError ? "error" : "idle";
}

const pageRowsCache = new WeakMap<object, unknown[]>();

function getPageRows<TData>(pages: DataResult<TData>[]) {
  const cached = pageRowsCache.get(pages);
  if (cached) return cached as TData[];

  const rows = pages.flatMap((page) => page.rows);
  pageRowsCache.set(pages, rows);
  return rows;
}
