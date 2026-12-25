export function getField(node: unknown, key: string): unknown {
  if (typeof node !== "object" || node === null || !(key in node)) {
    return undefined;
  }
  return (node as Record<string, unknown>)[key];
}
