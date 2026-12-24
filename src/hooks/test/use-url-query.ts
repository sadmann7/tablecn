import {
  type AnyDataTableConfig,
  type DataTableQueryState,
} from "@/lib/data-table-config";
import { useDataTableUrlState } from "@/registry/bases/radix/hooks/use-data-table-url-state";

interface UrlQueryProps<TConfig extends AnyDataTableConfig> {
  queryState: DataTableQueryState<TConfig>;
}

export function useUrlQuery<TConfig extends AnyDataTableConfig>(
  config: TConfig,
): UrlQueryProps<TConfig>;
export function useUrlQuery<TConfig extends AnyDataTableConfig>(
  config: TConfig,
  mode: "client",
): UrlQueryProps<TConfig> & { mode: "client" };
export function useUrlQuery<TConfig extends AnyDataTableConfig>(
  config: TConfig,
  mode: "client" | "server",
): UrlQueryProps<TConfig> & { mode: "client" | "server" };
export function useUrlQuery<TConfig extends AnyDataTableConfig>(
  config: TConfig,
  mode?: "client" | "server",
): UrlQueryProps<TConfig> & { mode?: "client" | "server" } {
  return { queryState: useDataTableUrlState(config), mode };
}
