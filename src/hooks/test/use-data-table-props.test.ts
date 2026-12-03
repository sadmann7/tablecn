import { describe, expectTypeOf, it } from "vitest";

import type { Task } from "@/db/schema";
import type {
  DataFetcher,
  DataResult,
  DataStatus,
} from "@/lib/data-table-types";
import type { UseDataTableProps as AriaProps } from "@/registry/bases/aria/hooks/use-data-table";
import type { UseDataTableProps as BaseProps } from "@/registry/bases/base/hooks/use-data-table";
import type { UseDataTableProps as RadixProps } from "@/registry/bases/radix/hooks/use-data-table";

interface Base {
  columns: [];
}

type ServerRows = Base & { data: Task[]; pageCount: number; rowCount?: number };
type ClientRows = Base & { mode: "client"; data: Task[] };
type Result = Base & { result: DataResult<Task> | undefined };
type Fetcher = Base & {
  fetcher: DataFetcher<Task>;
  pagination: "cursor";
};

describe.each([
  ["radix", {} as RadixProps<Task>],
  ["base", {} as BaseProps<Task>],
  ["aria", {} as AriaProps<Task>],
])("%s UseDataTableProps", (_, props) => {
  type Props = typeof props;

  it("accepts each input shape", () => {
    expectTypeOf<ServerRows>().toExtend<Props>();
    expectTypeOf<ServerRows & { status: DataStatus }>().toExtend<Props>();
    expectTypeOf<ClientRows>().toExtend<Props>();
    expectTypeOf<Result>().toExtend<Props>();
    expectTypeOf<Fetcher>().toExtend<Props>();
  });

  it("rejects mixed input shapes", () => {
    expectTypeOf<
      ServerRows & { fetcher: DataFetcher<Task> }
    >().not.toExtend<Props>();
    expectTypeOf<ClientRows & { pageCount: number }>().not.toExtend<Props>();
    expectTypeOf<Fetcher & { status: DataStatus }>().not.toExtend<Props>();
    expectTypeOf<Fetcher & { mode: "client" }>().not.toExtend<Props>();
    expectTypeOf<Result & { data: Task[] }>().not.toExtend<Props>();
    expectTypeOf<Result & { rowCount: number }>().not.toExtend<Props>();
    expectTypeOf<Base & { data: Task[] }>().not.toExtend<Props>();
    expectTypeOf<ClientRows & { pagination: "cursor" }>().not.toExtend<Props>();
  });
});
