interface LabeledColumn {
  id: string;
  columnDef: { header?: unknown; meta?: { label?: string } };
}

export function getColumnLabel({ id, columnDef }: LabeledColumn): string {
  const { header, meta } = columnDef;
  if (meta?.label) return meta.label;

  return typeof header === "string" && header ? header : id;
}
