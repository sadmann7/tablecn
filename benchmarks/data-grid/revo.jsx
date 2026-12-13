import { defineCustomElement } from "@revolist/revogrid/standalone/revo-grid.js";
defineCustomElement();
const grid = document.createElement("revo-grid");
grid.columns = window.fields.map(({ key }) => ({
  prop: key,
  name: key,
  size: 150,
  sortable: true,
}));
grid.rowSize = 36;
grid.filter = true;
grid.style.height = "600px";
window.start = () => {
  grid.source = window.rows;
  document.querySelector("main").append(grid);
};
window.control = {
  jump: (i) => grid.scrollToRow(i),
  sort: () => grid.updateColumnSorting({ prop: "score" }, "asc", false),
  filter: async () => {
    const plugin = (await grid.getPlugins()).find((p) => p.onFilterChange);
    await plugin.onFilterChange({
      status: [{ id: 1, type: "eq", value: window.match, relation: "and" }],
    });
  },
};
