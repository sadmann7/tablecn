import { DataEditor, GridCellKind } from "@glideapps/glide-data-grid";
import { useLayoutEffect, useRef, useState } from "react";
import { createRoot } from "react-dom/client";
import "@glideapps/glide-data-grid/dist/index.css";

import { controls } from "./controlled.mjs";

const root = createRoot(document.querySelector("main"));
window.start = () => root.render(<Grid />);

const columns = window.fields.map(({ key }) => ({ title: key, width: 150 }));
function Grid() {
  const [rows, setRows] = useState(window.rows);
  const ref = useRef(null);
  const [selection, setSelection] = useState();
  useLayoutEffect(() => {
    window.control = {
      ...controls(setRows),
      jump: (i) =>
        ref.current.scrollTo(0, i, "vertical", 0, 0, { vAlign: "start" }),
    };
  }, []);
  function getCellContent([x, y]) {
    const data = String(rows[y][columns[x].title]);
    return {
      kind: GridCellKind.Text,
      data,
      displayData: data,
      allowOverlay: x === 0,
    };
  }
  function onCellEdited([, y], cell) {
    setRows(rows.with(y, { ...rows[y], name: cell.data }));
  }
  return (
    <DataEditor
      ref={ref}
      width={1000}
      height={600}
      columns={columns}
      rows={rows.length}
      rowHeight={36}
      getCellContent={getCellContent}
      onCellEdited={onCellEdited}
      onVisibleRegionChanged={(r) => {
        window.topRow = r.y;
      }}
      gridSelection={selection}
      onGridSelectionChange={(s) => {
        window.focused = s.current?.cell;
        setSelection(s);
      }}
    />
  );
}
