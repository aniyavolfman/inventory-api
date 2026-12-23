import { and, eq, ne } from "drizzle-orm";
import type { Database } from "../db/database.js";
import { materials, movements } from "../db/schema.js";
import {
  getStock,
  type Material,
  MaterialDataError,
  parseName,
  parseSku,
  parseUnit,
  SkuTakenError,
} from "./materials.js";

export class UnitChangeError extends MaterialDataError {
  constructor() {
    super("Unit cannot change because the Material has Movements");
  }
}

/** At least one field must be present. */
export type MaterialChanges = { sku?: string; name?: string; unit?: string };

/**
 * Changes the given fields and returns the Material, or undefined if there is
 * no Material with this id. Throws `SkuTakenError` if another Material has the
 * SKU, `UnitChangeError` if the Unit would change and the Material has
 * Movements, and another `MaterialDataError` if the data is invalid.
 */
export function changeMaterial(
  db: Database,
  id: number,
  { sku, name, unit }: MaterialChanges,
): Material | undefined {
  const changes = {
    sku: sku === undefined ? undefined : parseSku(sku),
    name: name === undefined ? undefined : parseName(name),
    unit: unit === undefined ? undefined : parseUnit(unit),
  };
  // "immediate" takes the write lock before the checks, so that another process
  // cannot record a Movement or take the SKU between the checks and the update.
  return db.transaction(
    (tx) => {
      const current = getStock(tx, id);
      if (!current) {
        return undefined;
      }
      if (changes.sku !== undefined && isSkuTaken(tx, id, changes.sku)) {
        throw new SkuTakenError(changes.sku);
      }
      const changesUnit =
        changes.unit !== undefined && changes.unit !== current.unit;
      if (changesUnit && hasMovements(tx, id)) {
        throw new UnitChangeError();
      }
      const material = tx
        .update(materials)
        .set(changes)
        .where(eq(materials.id, id))
        .returning()
        .get();
      return { ...material, stock: current.stock };
    },
    { behavior: "immediate" },
  );
}

/** Tells if a Material other than this one has the SKU. */
function isSkuTaken(
  db: Pick<Database, "select">,
  id: number,
  sku: string,
): boolean {
  const other = db
    .select({ id: materials.id })
    .from(materials)
    .where(and(eq(materials.sku, sku), ne(materials.id, id)))
    .get();
  return other !== undefined;
}

function hasMovements(db: Pick<Database, "select">, id: number): boolean {
  const movement = db
    .select({ id: movements.id })
    .from(movements)
    .where(eq(movements.materialId, id))
    .limit(1)
    .get();
  return movement !== undefined;
}
