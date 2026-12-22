/** Returns the body if it has exactly these fields, all non-empty strings. */
export function parseStringFields<Field extends string>(
  body: unknown,
  fields: Field[],
): Record<Field, string> | undefined {
  if (typeof body !== "object" || body === null) {
    return undefined;
  }
  const values = body as Record<string, unknown>;
  const isValid =
    Object.keys(values).length === fields.length &&
    fields.every(
      (field) =>
        Object.hasOwn(values, field) &&
        typeof values[field] === "string" &&
        values[field] !== "",
    );
  return isValid ? (values as Record<Field, string>) : undefined;
}
