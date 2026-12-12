import { createColumnHelper } from "@tanstack/react-table";

import "./dist/theme.css";
import { useLayoutEffect, useState } from "react";
import { createRoot } from "react-dom/client";

import { getFilterFn } from "@/lib/data-grid-filters";
import { DataGrid } from "@/registry/bases/radix/components/data-grid/data-grid";
import { useDataGrid } from "@/registry/bases/radix/hooks/use-data-grid";
import { TooltipProvider } from "@/registry/bases/radix/ui/tooltip";

const helper = createColumnHelper();

const root = createRoot(document.querySelector("main"));
window.start = () =>
  root.render(
    <TooltipProvider>
      <Grid />
    </TooltipProvider>,
  );

const columns = helper.columns(
  window.fields.map(({ key, variant }) =>
    helper.accessor(key, {
      id: key,
      header: key,
      size: 150,
      filterFn: getFilterFn(),
      meta: {
        variant,
        label: key,
        options: window.states.map((value) => ({ value, label: value })),
      },
    }),
  ),
);

function Grid() {
  const [data, setData] = useState(window.rows);
  const props = useDataGrid({ columns, data, onDataChange: setData, getRowId });
  useLayoutEffect(() => {
    window.control = {
      sort: () => props.table.setSorting([{ id: "score", desc: false }]),
      filter: () =>
        props.table.setColumnFilters([
          { id: "status", value: { operator: "is", value: window.match } },
        ]),
    };
  });
  return <DataGrid {...props} height={600} aria-label="Records" />;
}

function getRowId(row) {
  return row.id;
}
