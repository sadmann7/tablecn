import { EMPTY_ARRAY } from "@base-ui/utils/empty";
import { useStableCallback } from "@base-ui/utils/useStableCallback";
import { useValueAsRef } from "@base-ui/utils/useValueAsRef";
import * as React from "react";

import type {
  DataResult,
  DataStatus,
  DataTableQuery,
} from "@/lib/data-table-types";

type DataTableFetcher<TData, TQuery extends DataTableQuery> = (
  query: TQuery,
  context: { signal: AbortSignal },
) => Promise<DataResult<TData>>;

interface UseDataTableFetchOptions<TQuery extends DataTableQuery> {
  query: TQuery;
  deps?: React.DependencyList;
}

interface FetchState<TData> {
  requestKey: string | null;
  result: DataResult<TData> | undefined;
  error: unknown;
}

const INITIAL_FETCH_STATE: FetchState<never> = {
  requestKey: null,
  result: undefined,
  error: undefined,
};

function useDataTableFetch<TData, TQuery extends DataTableQuery>(
  fetcher: DataTableFetcher<TData, TQuery>,
  { query, deps = EMPTY_ARRAY }: UseDataTableFetchOptions<TQuery>,
) {
  const [state, setState] =
    React.useState<FetchState<TData>>(INITIAL_FETCH_STATE);
  const [attempt, setAttempt] = React.useState(0);
  const depsVersion = useDepsVersion(deps);
  const fetcherRef = useValueAsRef(fetcher);
  const queryKey = JSON.stringify(query);
  const requestKey = `${depsVersion}:${attempt}:${queryKey}`;

  React.useEffect(() => {
    const controller = new AbortController();
    const request: TQuery = JSON.parse(queryKey);

    new Promise<DataResult<TData>>((resolve) => {
      resolve(fetcherRef.current(request, { signal: controller.signal }));
    }).then(
      (result) => {
        if (controller.signal.aborted) return;
        setState({ requestKey, result, error: undefined });
      },
      (error: unknown) => {
        if (controller.signal.aborted) return;
        setState((previous) => ({
          requestKey,
          result: previous.result,
          error,
        }));
      },
    );

    return () => controller.abort();
  }, [requestKey, queryKey, fetcherRef]);

  const onRetry = useStableCallback(() => setAttempt((value) => value + 1));

  const isSettled = state.requestKey === requestKey;
  const status: DataStatus = !isSettled
    ? state.result
      ? "refreshing"
      : "loading"
    : state.error === undefined
      ? "idle"
      : "error";

  return {
    data: state.result?.rows ?? EMPTY_ARRAY,
    rowCount: state.result?.rowCount,
    status,
    error: isSettled ? state.error : undefined,
    onRetry,
  };
}

function useDepsVersion(deps: React.DependencyList) {
  const [tracked, setTracked] = React.useState({ deps, version: 0 });
  if (getIsSameDeps(tracked.deps, deps)) return tracked.version;

  const version = tracked.version + 1;
  setTracked({ deps, version });
  return version;
}

function getIsSameDeps(
  previous: React.DependencyList,
  next: React.DependencyList,
) {
  return (
    previous.length === next.length &&
    previous.every((value, index) => Object.is(value, next[index]))
  );
}

export {
  type DataTableFetcher,
  useDataTableFetch,
  type UseDataTableFetchOptions,
};
