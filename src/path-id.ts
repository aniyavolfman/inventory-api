/** Returns undefined if the value cannot be an id. */
export function parseId(value: string | string[]): number | undefined {
  return typeof value === "string" && /^[1-9]\d*$/.test(value)
    ? Number(value)
    : undefined;
}
