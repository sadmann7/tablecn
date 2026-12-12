import { useLayoutEffect, useState } from "react";
import { DataGrid, renderTextEditor } from "react-data-grid";
import { createRoot } from "react-dom/client";
import "react-data-grid/lib/styles.css";

import { controls } from "./controlled.mjs";

const root = createRoot(document.querySelector("main"));
window.start = () => root.render(<Grid />);

const columns = window.fields.map(({ key }) => ({
  key,
  name: key,
  width: 150,
  renderEditCell: key === "name" ? renderTextEditor : undefined,
}));
function Grid() {
  const [rows, setRows] = useState(window.rows);
  useLayoutEffect(() => {
    window.control = controls(setRows);
  }, []);
  return (
    <DataGrid
      style={{ height: 600 }}
      rowHeight={36}
      columns={columns}
      rows={rows}
      onRowsChange={setRows}
    />
  );
}
