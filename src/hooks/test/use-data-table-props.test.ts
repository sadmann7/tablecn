import { describe, expectTypeOf, it } from "vitest";

import type { Task } from "@/db/schema";
import type { DataStatus } from "@/lib/data-table-types";
import type { UseDataTableProps as AriaProps } from "@/registry/bases/aria/hooks/use-data-table";
import type { UseDataTableProps as BaseProps } from "@/registry/bases/base/hooks/use-data-table";
import type { UseDataTableProps as RadixProps } from "@/registry/bases/radix/hooks/use-data-table";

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
});
