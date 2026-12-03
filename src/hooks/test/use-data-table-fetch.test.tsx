import { act, renderHook } from "@testing-library/react";
import * as React from "react";
import { describe, expect, it } from "vitest";

import type { DataResult, DataTableQuery } from "@/lib/data-table-types";

import { useDataTableFetch } from "@/hooks/use-data-table-fetch";
import { createDataTableConfig } from "@/lib/data-table-config";

interface Task {
  id: string;
  title: string;
}

interface Request {
  query: DataTableQuery;
  projectId: string;
  signal: AbortSignal;
  resolve: (result: DataResult<Task>) => void;
  reject: (error: unknown) => void;
}

interface HookProps {
  query: DataTableQuery;
  projectId: string;
}

const config = createDataTableConfig({ columns: { title: {} } });

const firstQuery = config.defaultQuery;
const secondQuery = { ...config.defaultQuery, page: 2 };

describe("useDataTableFetch", () => {
  it("loads, then shows the rows and row count", async () => {
    const { result, requests } = renderFetch();

    expect(result.current.status).toBe("loading");
    expect(result.current.data).toEqual([]);

    await act(async () => requests[0]?.resolve(getResult(["a", "b"], 12)));

    expect(result.current.status).toBe("idle");
    expect(result.current.data.map((row) => row.title)).toEqual(["a", "b"]);
    expect(result.current.rowCount).toBe(12);
  });

  it("keeps the rows while a new query loads", async () => {
    const { result, requests, rerender } = renderFetch();
    await act(async () => requests[0]?.resolve(getResult(["a"])));

    rerender({ query: secondQuery, projectId: "p1" });

    expect(result.current.status).toBe("refreshing");
    expect(result.current.data.map((row) => row.title)).toEqual(["a"]);
  });

  it("aborts the request a new query replaces and drops its late response", async () => {
    const { result, requests, rerender } = renderFetch();

    rerender({ query: secondQuery, projectId: "p1" });
    expect(requests[0]?.signal.aborted).toBe(true);

    await act(async () => requests[1]?.resolve(getResult(["second"])));
    await act(async () => requests[0]?.resolve(getResult(["first"])));

    expect(result.current.data.map((row) => row.title)).toEqual(["second"]);
    expect(result.current.status).toBe("idle");
  });

  it("refetches when a dependency changes but not for a new fetcher", async () => {
    const { requests, rerender } = renderFetch();
    await act(async () => requests[0]?.resolve(getResult(["a"])));

    rerender({ query: firstQuery, projectId: "p1" });
    expect(requests).toHaveLength(1);

    rerender({ query: firstQuery, projectId: "p2" });
    expect(requests).toHaveLength(2);
    expect(requests[1]?.projectId).toBe("p2");
  });

  it("refetches for an equal query only when its value changes", async () => {
    const { requests, rerender } = renderFetch();

    rerender({ query: { ...firstQuery }, projectId: "p1" });

    expect(requests).toHaveLength(1);
  });

  it("keeps the rows and reports the error when a refresh fails", async () => {
    const { result, requests, rerender } = renderFetch();
    await act(async () => requests[0]?.resolve(getResult(["a"], 1)));

    rerender({ query: secondQuery, projectId: "p1" });
    const error = new Error("Network down");
    await act(async () => requests[1]?.reject(error));

    expect(result.current.status).toBe("error");
    expect(result.current.error).toBe(error);
    expect(result.current.data.map((row) => row.title)).toEqual(["a"]);
    expect(result.current.rowCount).toBe(1);
  });

  it("retries the current query and clears the error", async () => {
    const { result, requests } = renderFetch();
    await act(async () => requests[0]?.reject(new Error("Network down")));
    expect(result.current.status).toBe("error");
    expect(result.current.data).toEqual([]);

    act(() => result.current.onRetry());

    expect(requests).toHaveLength(2);
    expect(requests[1]?.query).toEqual(firstQuery);
    expect(result.current.status).toBe("loading");
    expect(result.current.error).toBeUndefined();

    await act(async () => requests[1]?.resolve(getResult(["a"])));
    expect(result.current.status).toBe("idle");
  });

  it("catches a fetcher that throws before returning a promise", async () => {
    const { result } = renderHook(() =>
      useDataTableFetch<Task, DataTableQuery>(
        () => {
          throw new Error("Bad query");
        },
        { query: firstQuery },
      ),
    );
    await act(async () => {});

    expect(result.current.status).toBe("error");
    expect(result.current.error).toEqual(new Error("Bad query"));
  });

  it("settles once under StrictMode", async () => {
    const { result, requests } = renderFetch({ strict: true });

    const live = requests.filter((request) => !request.signal.aborted);
    expect(live).toHaveLength(1);
    await act(async () => live[0]?.resolve(getResult(["a"])));

    expect(result.current.status).toBe("idle");
    expect(result.current.data.map((row) => row.title)).toEqual(["a"]);
  });
});

function renderFetch({ strict = false } = {}) {
  const requests: Request[] = [];

  const rendered = renderHook(
    ({ query, projectId }: HookProps) =>
      useDataTableFetch(
        (request, { signal }) =>
          new Promise<DataResult<Task>>((resolve, reject) => {
            requests.push({
              query: request,
              projectId,
              signal,
              resolve,
              reject,
            });
          }),
        { query, deps: [projectId] },
      ),
    {
      initialProps: { query: firstQuery, projectId: "p1" },
      wrapper: strict ? React.StrictMode : undefined,
    },
  );

  return { ...rendered, requests };
}

function getResult(titles: string[], rowCount?: number): DataResult<Task> {
  return {
    rows: titles.map((title) => ({ id: title, title })),
    rowCount,
  };
}
