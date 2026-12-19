import {
  type AnyDataTableConfig,
  type InferDataTableQuery,
} from "@/lib/data-table-config";
import { useDataTableUrlState } from "@/registry/bases/radix/hooks/use-data-table-url-state";

interface UrlQueryProps<TConfig extends AnyDataTableConfig> {
  config: TConfig;
  query: InferDataTableQuery<TConfig>;
  onQueryChange: (query: InferDataTableQuery<TConfig>) => void;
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
  const { query, onQueryChange } = useDataTableUrlState(config);
  return { config, query, onQueryChange, mode };
}
