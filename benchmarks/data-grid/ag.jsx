import { AllCommunityModule, ModuleRegistry } from "ag-grid-community";
import { AgGridReact } from "ag-grid-react";
import { createRoot } from "react-dom/client";
ModuleRegistry.registerModules([AllCommunityModule]);
const columnDefs = window.fields.map(({ key }) => ({
  field: key,
  width: 150,
  editable: key === "name",
  filter: key === "status" ? "agTextColumnFilter" : false,
}));

const root = createRoot(document.querySelector("main"));
window.start = () =>
  root.render(
    <AgGridReact
      rowData={window.rows}
      columnDefs={columnDefs}
      rowHeight={36}
      onGridReady={ready}
    />,
  );

function ready({ api }) {
  window.control = {
    jump: (i) => api.ensureIndexVisible(i, "top"),
    sort: () =>
      api.applyColumnState({ state: [{ colId: "score", sort: "asc" }] }),
    filter: () =>
      api.setFilterModel({
        status: { filterType: "text", type: "equals", filter: window.match },
      }),
  };
}
