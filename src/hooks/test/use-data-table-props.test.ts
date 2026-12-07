import { describe, expectTypeOf, it } from "vitest";

import type { Task } from "@/db/schema";
import type { DataStatus, DataTableQuery } from "@/lib/data-table-types";
import type {
  UseControlledDataTableProps as AriaControlledProps,
  UseDataTableProps as AriaProps,
} from "@/registry/bases/aria/hooks/use-data-table";
import type {
  UseControlledDataTableProps as BaseControlledProps,
  UseDataTableProps as BaseProps,
} from "@/registry/bases/base/hooks/use-data-table";
import type {
  UseControlledDataTableProps as RadixControlledProps,
  UseDataTableProps as RadixProps,
} from "@/registry/bases/radix/hooks/use-data-table";

interface Base {
  columns: [];
  data: Task[];
}

describe.each([
  ["radix", {} as RadixProps<Task>],
  ["base", {} as BaseProps<Task>],
  ["aria", {} as AriaProps<Task>],
])("%s UseDataTableProps", (_, props) => {
  type Props = typeof props;

  it("accepts the call sites main accepts", () => {
    expectTypeOf<Base & { pageCount: number }>().toExtend<Props>();
    expectTypeOf<
      Base & { mode: "server"; pageCount: number }
    >().toExtend<Props>();
    expectTypeOf<Base & { mode: "client" }>().toExtend<Props>();
  });

  it("accepts the async additions on the same flat type", () => {
    expectTypeOf<Base & { rowCount: number }>().toExtend<Props>();
    expectTypeOf<
      Base & { status: DataStatus; error: unknown; onRetry: () => void }
    >().toExtend<Props>();
    expectTypeOf<
      Base & {
        hasNextPage: boolean;
        loadMore: { status: "idle"; onLoadMore: () => void };
      }
    >().toExtend<Props>();
  });

  it("stays a plain object type that Pick and Omit keep whole", () => {
    expectTypeOf<Pick<Props, "pageCount">>().toEqualTypeOf<{
      pageCount?: number;
    }>();
    expectTypeOf<Omit<Props, "data">>().not.toHaveProperty("data");
    expectTypeOf<Omit<Props, "data">>().toHaveProperty("rowCount");
  });

  it("needs data", () => {
    expectTypeOf<{ columns: []; pageCount: number }>().not.toExtend<Props>();
  });

  it("does not accept controlled query props on the URL hook", () => {
    expectTypeOf<Props>().not.toHaveProperty("query");
  });
});

describe.each([
  ["radix", {} as RadixControlledProps<Task>],
  ["base", {} as BaseControlledProps<Task>],
  ["aria", {} as AriaControlledProps<Task>],
])("%s UseControlledDataTableProps", (_, props) => {
  type Props = typeof props;

  it("requires query and rejects URL-only options", () => {
    expectTypeOf<Base & { query: DataTableQuery }>().toExtend<Props>();
    expectTypeOf<Base>().not.toExtend<Props>();
    expectTypeOf<Props>().not.toHaveProperty("shallow");
    expectTypeOf<Props>().not.toHaveProperty("history");
  });
});
