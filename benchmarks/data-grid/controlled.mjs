export function controls(setRows) {
  return {
    sort: () => setRows((rows) => rows.toSorted((a, b) => a.score - b.score)),
    filter: () =>
      setRows((rows) => rows.filter((row) => row.status === window.match)),
  };
}
